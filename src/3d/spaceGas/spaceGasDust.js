// src/3d/spaceGas/spaceGasDust.js
//
// PYŁ GAZU (docs/PLAN-gazy-kosmos.md GK-4; D2 2026-10-22: drobiny zostają, 80 tys. na Wysokiej): drobiny TAM, GDZIE GAZ —
// rodzą się z gęstości pola (losowa komórka w kadrze przyjęta z prawdopodobieństwem (ρ / ρ₀)³, do 6 prób na klatkę),
// lecą z prędkością gazu, gasną po swoim życiu, szybciej w rzednącym gazie; poza oknem pola i w komórce stałej giną.
// 1:1 z dema (dustStep / dust), poza układem: pozycje WZGLĘDEM ROGU OKNA POLA (świat gry, y w dół) — liczby
// rzędu 0…N·64, bez float32 przy 1,6 mln j. od Słońca (dema: pył stał przy 8 mln j.). Przesunięcie okna przesuwa
// drobiny o tyle samo w tym samym kroku (`shift`); siatka stoi w `mesh.position` = róg okna (double).
// `SpaceDust3D` (pył kosmiczny — wrażenie lotu) zostaje bez zmian: ten pył jest tylko w gazie.
//
// Obraz: kwad instancji (Mesh + InstancedBufferGeometry, wierzchołki z buforów storage), mieszanie addytywne,
// w passie ortho po dolnej połowie gazu, przed efektami (górna połowa gazu przygasza go jak efekty — `Ttop` dema).
// Światło: Słońce z mapy światła (samocień gazu) × maska słońca Core3D (fragment), światła siatki Core3D.fx.grid
// w wierzchołkach, odrobina otoczenia. Kłęby (10% drobin) — duże i ciemne, drobiny — małe.

import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, Return, float, int, uint, vec2, vec3, vec4, uniform, instancedArray, instanceIndex, hash, texture,
  positionGeometry, varyingProperty, mix, smoothstep, saturate, exp, min, max, dot, select
} from 'three/tsl';
import { billboardOffset, tiltLayerShift } from '../tsl/billboard3D.js';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { sunVisibility } from '../sunShadowMask.js';
import { SPACE_GAS_WINDOW_EDGE, spaceGasKernelCount } from './spaceGasLayout.js';

/** Kolejka passa ortho: po dolnej połowie gazu (−45), przed efektami gry (≥ 0). */
export const SPACE_GAS_DUST_ORDER = -40;

/**
 * NAJMNIEJSZY BOK DROBINY W PX (2026-10-29, „przy oddaleniu gazy drżą”): bok drobiny jest w j. świata (5,8–13 j.), więc
 * przy oddaleniu ma 0,2–1,6 px bufora, a fragment liczy się w środku piksela (próbki MSAA) — drobina raz znika, raz
 * oddaje cały szczyt maski jednemu pikselowi, przy każdym ruchu kamery i gazu inaczej (migotanie; przy wył. pyle drżenie
 * znikało). Kwad rośnie do `minPx` px bufora, jasność × (bok / bok_min)² — ENERGIA drobiny w obrazie bez zmian, bez
 * loterii pokrycia (2,5 px: zmiana energii 1–3% na klatkę; 2 px — wciąż 14–18%); z MSAA drobiny poniżej ~1 px dodatkowo
 * gasną (`fade` [px] — smoothstep; `spaceGasDustFadeFor`) tak, jak dawny raster z MSAA gubił ich energię — średnia
 * jasność pyłu przy każdym zoomie jak dawniej, przy największym oddaleniu okno nie robi się jaśniejszą plamą. Lustro
 * wzoru shadera (testy).
 * @param {number} spx bok drobiny na ekranie [px bufora]
 * @param {number} minPx najmniejszy bok [px] (0 — wyłączone: dawny wzór)
 * @param {number} fadeLo / fadeHi zanik drobin poniżej [px] (fadeHi ≤ fadeLo — bez zaniku)
 * @returns {{ grow: number, keep: number }} mnożnik boku (≥ 1) i mnożnik jasności
 */
export function spaceGasDustScreenCpu(spx, minPx, fadeLo, fadeHi) {
  const grow = Math.max(minPx / Math.max(spx, 1e-6), 1);
  let t = fadeHi > fadeLo ? (spx - fadeLo) / (fadeHi - fadeLo) : 1;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return { grow, keep: (1 / (grow * grow)) * t * t * (3 - 2 * t) };
}

/**
 * Zanik drobin < ~1 px (`fadePx` [od, do] px) przy `msaaSamples` próbkach celu sceny (Core3D.msaaSamples) — null: bez
 * zaniku. Zanik oddaje średnią jasność DAWNEGO rastra, a ta zależy od MSAA: z MSAA 4 fragment liczy się w środku
 * piksela, a pokrycie w próbkach przy jego rogach — drobina < 1 px zwykle nie trafiała w żadną albo dostawała maskę spoza
 * kwadu (0,82 / 0,50 / 0,03 energii przy zoomie 0,1 / 0,0667 / 0,035); bez MSAA piksel liczy się, gdy jego środek leży
 * w kwadzie, z maską w tym środku — średnio bez straty (≈ ideał), więc zanik tylko ściemniałby pył (przegląd 2026-10-29:
 * 0,50 / 0,19 / 0,02 dawnej jasności przy zoomie 0,0667 / 0,05 / 0,035). Najmniejszy bok z zachowaniem energii zostaje
 * w obu (migotanie). Wybór robi `SpaceGas._update` co klatkę z `Core3D.msaaSamples` (próbki celu sceny z opcji grafiki
 * — ustalone przy starcie urządzenia; `Core3D.setMsaaEnabled` w narzędziach zmienia je w biegu).
 */
export function spaceGasDustFadeFor(msaaSamples, fadePx) {
  return Number(msaaSamples) > 1 && fadePx && fadePx[1] > fadePx[0] ? fadePx : null;
}

/**
 * Lustro CPU środka obrazu drobiny w SCENIE (względem siatki w rogu okna): px, py — pozycja drobiny (świat gry względem
 * rogu, y w dół), pz — jej z, tk = (tkx, tky) — przesunięcie warstw kamery pochylonej (`tiltLayerK`, −tg · (sin roll,
 * cos roll); z góry 0). Obraz przesunięty o z · tk leży w kadrze tam, gdzie punkt płaszczyzny gry (x, −y, 0); głębia z.
 */
export function spaceGasDustImageCpu(px, py, pz, tkx = 0, tky = 0, out = { x: 0, y: 0, z: 0 }) {
  out.x = px + pz * tkx;
  out.y = -py + pz * tky;
  out.z = pz;
  return out;
}

export class SpaceGasDust {
  /**
   * @param {import('./spaceGasSim.js').SpaceGasSim} sim
   * @param {import('./spaceGasMaps.js').SpaceGasMaps} maps
   * @param {object} o count — drobin, grid — Core3D.fx.grid albo null, layer
   */
  constructor(sim, maps, { count = 80000, grid = null, layer = 0, name = 'SpaceGasDust' } = {}) {
    this.sim = sim;
    this.maps = maps;
    // kInit / kStep liczą `count` wątków BEZ strażnika `instanceIndex < count` (three r183: ceil(count / 64) grup po 64) —
    // liczba drobin w górę do wielokrotności 64, z ostrzeżeniem (spaceGasLayout.js spaceGasKernelCount)
    this.count = count = spaceGasKernelCount(count, `${name}: drobiny`);
    const U = this.U = {
      live: uniform(1),
      dt: uniform(0),
      frame: uniform(0, 'uint'),
      shift: uniform(new THREE.Vector2()),      // przesunięcie drobin po przesunięciu okna [j.] (stary róg − nowy)
      birth: uniform(new THREE.Vector4(0, 0, 1, 1)), // prostokąt narodzin względem rogu okna: x0, y0, szer., wys. [j.]
      dustW: uniform(new THREE.Vector4(1, 0.5, 0.3, 1)), // waga kanałów gazu dla pyłu
      dustRho: uniform(0.45),                   // ρ₀ — gęstość pełnego budżetu drobin
      sulfurDim: uniform(0.3),                  // pył w ławicy siarki ciemniejszy: × (1 − dim · udział siarki w komórce)
      // obraz
      color: uniform(new THREE.Color(0.1, 0.085, 0.07)),
      sun: uniform(new THREE.Color(1, 0.9, 0.78)),
      gain: uniform(1),
      ambient: uniform(0.22),
      gridGain: uniform(0.12),
      fade: uniform(1),
      edge: uniform(1),                         // 1 — drobiny gasną miękko przy brzegu okna (jak mapa), 0 — twardy brzeg
      mapO: uniform(new THREE.Vector2()),       // róg okna − róg mapy [j.] (pozycja drobiny → mapa światła)
      mapInv: uniform(new THREE.Vector2(1, 1)), // 1 / bok mapy [1/j.]
      gridOff: uniform(new THREE.Vector3()),    // róg okna w scenie − początek siatki świateł (double na CPU)
      // najmniejszy bok w px (spaceGasDustScreenCpu): px bufora na j. świata (kamera z góry: zoom · pxScale), bok [px]
      // i zanik drobin poniżej [px]; wyłączone (A/B, kamery 3D): minPx 0, zanik (−2, −1) — dawny wzór bit w bit
      pxPerUnit: uniform(0),
      minPx: uniform(0),
      fadeLo: uniform(-2),
      fadeHi: uniform(-1)
    };
    this.pos = instancedArray(count, 'vec4').setName(`${name}Pos`);   // x y (względem rogu okna), z, ziarno
    this.vel = instancedArray(count, 'vec4').setName(`${name}Vel`);   // vx vy vz, wiek (< 0 — czeka na narodziny)
    this._buildKernels();
    this.mesh = this._buildMesh(grid, layer, name);
    this._reset = true;
  }

  _buildKernels() {
    const U = this.U, sim = this.sim, N = sim.N, C = sim.cell, count = this.count;
    const { velA, velB, denA } = sim.buf;
    const P0 = this.pos, V0 = this.vel;
    const life = (i) => hash(i.add(uint(7919))).mul(6.0).add(4.0);
    this._life = life;
    this.kInit = Fn(() => {
      If(U.live.lessThan(0.5), () => { Return(); });
      const i = instanceIndex;
      P0.element(i).assign(vec4(0.0, 0.0, 0.0, hash(i.add(uint(33331)))));
      V0.element(i).assign(vec4(0.0, 0.0, 0.0, -1.0));
    })().compute(count).setName('spaceGasDustInit');

    const inWin = (c) => c.x.greaterThan(1.0).and(c.x.lessThan(N - 1)).and(c.y.greaterThan(1.0)).and(c.y.lessThan(N - 1));
    const cellOf = (c) => int(c.x).add(int(c.y).mul(int(N)));
    this.kStep = Fn(() => {
      If(U.live.lessThan(0.5), () => { Return(); });
      const i = instanceIndex;
      const P = P0.element(i).toVar();
      const V = V0.element(i).toVar();
      P.assign(vec4(P.xy.add(U.shift), P.zw));
      const lf = life(i).toVar();
      const cp = P.xy.div(C).toVar();
      const alive = select(V.w.greaterThanEqual(0.0).and(V.w.lessThan(lf)).and(inWin(cp)), float(1.0), float(0.0)).toVar();
      If(alive.greaterThan(0.5), () => {
        const k = cellOf(cp).toVar();
        If(velB.element(k).w.greaterThan(1.5), () => { alive.assign(0.0); });
        const rho = dot(denA.element(k), U.dustW);
        const gv = velA.element(k).mul(C);
        const nxy = V.xy.add(gv.sub(V.xy).mul(min(U.dt.mul(2.5), 1.0)));
        const nV = vec3(nxy, V.z.mul(exp(U.dt.mul(-0.6)))).toVar();
        P.assign(vec4(P.xyz.add(nV.mul(U.dt)), P.w));
        // w rzednącym gazie drobina gaśnie szybciej (budżet ∝ gęstość)
        V.assign(vec4(nV, V.w.add(U.dt.mul(float(1.0).add(float(1.0).sub(smoothstep(0.0, U.dustRho.mul(0.3), rho)).mul(5.0))))));
      });
      If(alive.lessThan(0.5), () => {
        const born = float(0.0).toVar();
        Loop({ start: 0, end: 6, type: 'int', condition: '<', name: 'sgd' }, ({ sgd }) => {
          If(born.lessThan(0.5), () => {
            const s = i.mul(uint(6)).add(uint(sgd)).add(U.frame.mul(uint(count * 6 + 17))).toVar();
            const hx = hash(s.mul(uint(3)));
            const hy = hash(s.mul(uint(3)).add(uint(1)));
            const ha = hash(s.mul(uint(3)).add(uint(2)));
            const cand = U.birth.xy.add(U.birth.zw.mul(vec2(hx, hy))).toVar();
            const cc = cand.div(C).toVar();
            If(inWin(cc), () => {
              const k = cellOf(cc).toVar();
              // przyjęcie ∝ (ρ / ρ₀)³: drobiny tam, gdzie gaz gęsty
              const r = saturate(dot(denA.element(k), U.dustW).div(U.dustRho));
              If(ha.lessThan(r.mul(r).mul(r)).and(velB.element(k).w.lessThan(1.5)), () => {
                P.assign(vec4(cand, hash(s.add(uint(911))).sub(0.5).mul(600.0), P.w));
                V.assign(vec4(velA.element(k).mul(C), 0.0, 0.0));
                born.assign(1.0);
              });
            });
          });
        });
        If(born.lessThan(0.5), () => { V.assign(vec4(V.xyz, -1.0)); });
      });
      P0.element(i).assign(P);
      V0.element(i).assign(V);
    })().compute(count).setName('spaceGasDustStep');
  }

  _buildMesh(grid, layer, name) {
    const U = this.U;
    const maps = this.maps;
    const vSun = varyingProperty('vec3', 'vSgdSun');
    const vRest = varyingProperty('vec3', 'vSgdRest');
    const vQ = varyingProperty('vec2', 'vSgdQ');
    const m = new THREE.NodeMaterial();
    m.name = name;
    m.lights = false;
    m.fog = false;
    m.transparent = true;
    m.depthWrite = false;
    m.depthTest = true;
    m.side = THREE.DoubleSide;
    m.forceSinglePass = true;
    blendAddytywnePremul(m);
    m.positionNode = Fn(() => {
      const P = this.pos.element(instanceIndex).toVar();
      const V = this.vel.element(instanceIndex).toVar();
      const seed = P.w;
      const age = V.w;
      const lf = this._life(instanceIndex);
      // brzeg okna pola: drobiny giną na brzegu (krok), więc gasną przed nim w pasie SPACE_GAS_WINDOW_EDGE (4%) okna — jak
      // waga okna mapy (kw); przy oddaleniu okno jest mniejsze od kadru, a twardy brzeg pyłu rysował prostokąt
      const NW = this.sim.N * this.sim.cell;
      const de = min(min(P.x, float(NW).sub(P.x)), min(P.y, float(NW).sub(P.y)));
      const edgeK = mix(float(1.0), smoothstep(0.0, NW * SPACE_GAS_WINDOW_EDGE, de), U.edge);
      const fade = smoothstep(0.0, 0.6, age).mul(float(1.0).sub(smoothstep(lf.sub(0.9), lf, age))).mul(U.fade).mul(edgeK).toVar();
      const puff = select(seed.lessThan(0.1), float(1.0), float(0.0)).toVar();
      const sizeW = mix(seed.mul(8.0).add(5.0), seed.mul(260.0).add(40.0), puff).mul(select(age.lessThan(0.0), float(0.0), float(1.0))).toVar();
      // najmniejszy bok w px z zachowaniem energii (spaceGasDustScreenCpu — lustro): wyłączone → grow 1, keep 1
      const spx = sizeW.mul(U.pxPerUnit).toVar();
      const grow = max(U.minPx.div(max(spx, 1e-6)), 1.0).toVar();
      const size = sizeW.mul(grow);
      const keep = float(1.0).div(grow.mul(grow)).mul(smoothstep(U.fadeLo, U.fadeHi, spx)).toVar();
      // scena: x gry, −y gry (siatka w rogu okna, bez odbicia)
      const local = vec3(P.x, P.y.negate(), P.z).toVar();
      // Słońce z mapy światła (samocień gazu) — w fragmencie × maska słońca Core3D
      const muv = P.xy.add(U.mapO).mul(U.mapInv);
      const tsun = texture(maps.lightTex, muv).level(0).x;
      // udział siarki (kanał y) w gazie komórki drobiny — pył ławicy siarki ciemniejszy (decyzja użytkownika 2026-10-22)
      const C = this.sim.cell, N = this.sim.N;
      const cp = P.xy.div(C);
      const ic = (v) => min(max(int(v), int(0)), int(N - 1));
      const ci = ic(cp.x).add(ic(cp.y).mul(int(N)));
      const den = this.sim.buf.denA.element(ci).toVar();
      const sulfur = den.y.mul(U.dustW.y).div(max(dot(den, U.dustW), 1e-4));
      const dim = float(1.0).sub(U.sulfurDim.mul(saturate(sulfur)));
      const base = U.color.mul(seed.mul(0.8).add(0.5)).mul(mix(float(1.0), float(0.12), puff)).mul(U.gain).mul(dim).toVar();
      const k = fade.mul(mix(float(1.0), float(0.3), puff)).mul(keep).toVar();
      vSun.assign(base.mul(U.sun).mul(tsun.mul(0.75)).mul(k));
      const rest = vec3(U.ambient).toVar();
      if (grid) {
        const g = vec3(0.0).toVar();
        grid.loop(U.gridOff.add(local), ({ att, col, scatter }) => { g.addAssign(col.mul(att).mul(scatter.mul(0.65).add(0.35))); });
        rest.addAssign(g.mul(U.gridGain));
      }
      vRest.assign(base.mul(rest).mul(k));
      const q = positionGeometry.xy.mul(2.0);
      vQ.assign(q);
      // KAMERA POCHYLONA (audyt efektów 2026-12-03, etap 3): z drobiny (±300) zostaje głębią (kolejność z kadłubami
      // i połówkami gazu, światło siatki w punkcie 3D), a obraz leży na płaszczyźnie gry — przesunięcie o z · tk
      // (`tiltLayerShift`, z obrazu = 0; spaceGasDustImageCpu — lustro). Bez tego przy pochyleniu drobina wisiała w kadrze
      // 0,64 · z nad komórką pola (±193 j.): dziura i ślad za kadłubem w pyle rozmyte w pionie, pył grubszy niż warstwa
      // gazu (połówki leżą na płaszczyźnie — tiltPlaneShift). Z góry i w kamerach 3D tk = 0 — bit w bit.
      return local.add(tiltLayerShift(P.z)).add(billboardOffset(q.x.mul(size).mul(0.5), q.y.mul(size).mul(0.5)));
    })();
    m.fragmentNode = Fn(() => {
      const r2 = dot(vQ, vQ);
      const mask = exp(r2.mul(-4.0)).mul(float(1.0).sub(smoothstep(0.75, 1.0, r2)));
      const c = vSun.mul(sunVisibility()).add(vRest).mul(mask).toVar();
      return vec4(c, max(c.x, max(c.y, c.z)));
    })();
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0]), 3));
    geo.setIndex([0, 1, 2, 2, 1, 3]);
    geo.instanceCount = this.count;
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = SPACE_GAS_DUST_ORDER;
    mesh.layers.set(layer);
    mesh.visible = false;
    return mesh;
  }

  kernels() { return [this.kInit, this.kStep]; }

  warm(renderer) {
    if (!renderer) return;
    const live = this.U.live.value;
    this.U.live.value = 0;
    try { renderer.compute(this.kernels()); } finally { this.U.live.value = live; }
  }

  /** Drobiny od nowa (start okna pola). */
  requestReset() { this._reset = true; }

  /** Wygląd sceny (barwa pyłu, wagi kanałów, ρ₀). */
  syncLook(look) {
    const U = this.U;
    U.color.value.setRGB(look.dustColor[0], look.dustColor[1], look.dustColor[2]);
    U.sun.value.setRGB(look.sun[0] * look.sunGain, look.sun[1] * look.sunGain, look.sun[2] * look.sunGain);
    const w = look.dustW;
    U.dustW.value.set(w[0], w[1], w[2], w[3]);
    U.dustRho.value = look.dustRho;
    U.sulfurDim.value = look.dustSulfurDim ?? 0;
  }

  /**
   * Krok klatki: dt czasu gry (0 — pauza: drobiny stoją, martwe dalej czekają), róg okna i mapy (względem kotwicy),
   * kadr do narodzin, początek siatki świateł. Zwraca liczbę dispatchy.
   */
  frame(renderer, dt, ctx, anchorX, anchorY, mapRect, fade) {
    const U = this.U, sim = this.sim, C = sim.cell;
    const ox = sim.ox * C, oy = sim.oy * C;
    if (this._ox === undefined || this._reset) { this._ox = ox; this._oy = oy; }
    U.shift.value.set(this._ox - ox, this._oy - oy);
    this._ox = ox; this._oy = oy;
    U.dt.value = Math.max(0, Math.min(dt, 0.1));
    U.frame.value = (U.frame.value + 1) >>> 0;
    // narodziny w kadrze × 1,25 (względem rogu okna)
    const bw = mapRect.w * 1.25, bh = mapRect.h * 1.25;
    U.birth.value.set(mapRect.cx - bw * 0.5 - ox, mapRect.cy - bh * 0.5 - oy, bw, bh);
    U.mapO.value.set(ox - (mapRect.cx - mapRect.w * 0.5), oy - (mapRect.cy - mapRect.h * 0.5));
    U.mapInv.value.set(1 / mapRect.w, 1 / mapRect.h);
    U.fade.value = fade;
    const wx = anchorX + ox, wy = anchorY + oy;
    const g = ctx && ctx.origin;
    U.gridOff.value.set(wx - (g ? g.x : 0), -wy - (g ? g.y : 0), 0);
    this.mesh.position.set(wx, -wy, 0);
    let n = 0;
    if (renderer) {
      if (this._reset) { renderer.compute([this.kInit, this.kStep]); n = 2; } else { renderer.compute(this.kStep); n = 1; }
    }
    this._reset = false;
    return n;
  }

  setVisible(on) { this.mesh.visible = on; }

  /**
   * Najmniejszy bok drobiny na ekranie (spaceGasDustScreenCpu): pxPerUnit — px bufora na j. świata w kamerze z góry
   * (Core3D.viewZoom; 0 — kamera 3D: wyłączone), minPx — bok [px] (0 — wyłączone), fade = [od, do] — zanik drobin
   * poniżej [px] (null — bez zaniku: cel sceny bez MSAA, spaceGasDustFadeFor). Wyłączone = dawny wzór bit w bit (bok
   * i jasność × 1).
   */
  setScreen(pxPerUnit, minPx, fade) {
    const U = this.U;
    const on = pxPerUnit > 0 && minPx > 0 && Number.isFinite(pxPerUnit);
    U.pxPerUnit.value = on ? pxPerUnit : 0;
    U.minPx.value = on ? minPx : 0;
    const f = on && fade && fade[1] > fade[0];
    U.fadeLo.value = f ? fade[0] : -2;
    U.fadeHi.value = f ? fade[1] : -1;
  }
}
