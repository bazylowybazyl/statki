// src/3d/shield/tarczaDawna3D.js
//
// NOWA GRA — TARCZE „JAK W STAREJ GRZE” NA POLU 3D: port dawnej puli (`shieldPool.js` — dema/tarcza-webgpu, ta sama
// symulacja i ten sam wygląd) z płaskiej siatki czaszy na ZAMKNIĘTE POLE 3D dookoła okrętu (płytki `plytkiTarczy3D.js`
// z kształtu rdzenia). Dawna pula i demo zostają bez zmian; uproszczony wygląd (stan płytki ze wzoru) — `shieldPool3D.js`
// (przełącznik w grze „Wygląd tarcz”).
//
// CO JEST 1:1 Z DAWNEJ PULI (te same kernele compute, liczby i shadery — przeniesione z 2D na 3D):
//  • CIAŁO MIĘKKIE płytek (sprężyny do sąsiadów, ściskanie 3,2 × rozciąganie, wybrzuszenie, tłumienie, granica płynięcia
//    i wgniecenie plastyczne, gojenie), ŻAR (stygnięcie i wyrównanie z sąsiadami), STRES (obwiednia naprężenia),
//    FALA h_tt = c²∇²h − γh_t − kh (laplasjan po sąsiadach, dziury odbijają), ENERGIA z rozpływem (przeciążenie →
//    pomarańcz); podkroki 1/480 s parami, zdarzenia klatki (krater, żar, błysk rdzenia, impuls fali, energia);
//  • PĘKNIĘCIE (`SHIELD_SHATTER`): czoło rys od ostatniego trafienia, szwy zapalają się przed czołem, płytki odpadają
//    z rozrzutem, odłamki (8%) lecą z fizyką (odrzut przy punkcie, dryf, obrót, opór), pył gaśnie w miejscu;
//  • ROZRUCH / GASZENIE: siatka odrasta za czołem, czoło pcha falę; SŁABE POLE (< 35% HP): czerwień, drżenie;
//  • ISKRY (compute): ślizg po powierzchni pola (promień z mapy sześcianu kształtu), mniejszość odlatuje;
//  • wygląd płytki (rampa żaru, szwy stresu, rysy, błysk, połysk fali, odłamki szkła pola) — shader dawnej puli;
//  • POŚWIATA POLA NA PANCERZU (plamy mnożące obraz kadłuba pod rozgrzaną łatą i falą);
//  • ZAŁAMANIE TŁA (warstwa DIST — przechył płytek × maska świecenia; czasza pokazanej tarczy — soczewka przy brzegu);
//  • TARCZA POKAZANA (tryb TARCZE gracza): czasza pola z gładkim świecącym brzegiem, prądy energii, migotanie,
//    zmarszczki (słabe impulsy samej fali), płytki jako faktura pola.
// ZMIANY WYMUSZONE PRZEZ 3D (opis w regule `tarcze`, § „Nowa gra: tarcze 3D”): przesunięcia ciała miękkiego w płaszczyźnie
// stycznej każdej płytki (baza z normalnej), sąsiedzi z odległości 3D (`sasiedziPlytek` — szwy obszarów osi połączone),
// pole zamknięte (bez brzegu siatki — brak sąsiada = brak sprężyny), czoło rozruchu od szczytu pola do dna, brzeg czaszy
// pokazanej = SYLWETKA pola (fresnel), przebicie liczy RDZEŃ (bity dziur binów → płytki odpadają jak przy przebiciu).
//
// PULA: `SLOTY_3D` slotów × `POJEMNOSC_3D` płytek (stan GPU), geometria płytek wspólna z pulą uproszczoną (bufor
// `tilesB` i bity dziur `dziuryB` z `ShieldPool3D` — wgrane raz). Kernele płytek liczą tylko AKTYWNE sloty (wątki
// k · CAP + płytka → slot z listy aktywnych, `count` = n · CAP), iskry — łuk żywych w pierścieniu; wszystko jednym
// `renderer.compute` na klatkę (klej). Rysunki = instancje aktywnych slotów. Duże liczby: siatki w grupie okrętów, poza
// slotu względem początku siatek (klej `src/gra/tarcze/obraz.js`).
import * as THREE from 'three/webgpu';
import { widokWAtmosferze } from '../okretySzkielet/atmosfera.js';
import {
  Fn, If, Loop, abs, atan, cameraProjectionMatrix, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, fwidth, instancedArray,
  instanceIndex, int, length, max, min, mix, modelViewMatrix, normalize, positionGeometry, screenSize, select, sin, smoothstep,
  sqrt, step, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4, texture, hash, saturate, log
} from 'three/tsl';
import { fxNoise } from '../fx/noise.js';
import { PLYTKA_VEC4, PLYTKA_FLOAT, sasiedziPlytek } from './plytkiTarczy3D.js';
import { SLOTY_3D, POJEMNOSC_3D, MODELE_3D, SLOWA_DZIUR } from './shieldPool3D.js';
import { SHIELD_SHATTER, SHIELD_HIT_CLASS, SHIELD_SPARK_CLASS, SHIELD_SPARK_COUNT_SCALE, shieldHash12 } from './shieldPool.js';
import { ISKRA_POLA } from '../../okrety-szkielet/tarcze/ksztalt.js';

export { SHIELD_SHATTER, SHIELD_HIT_CLASS, SHIELD_SPARK_CLASS, SHIELD_SPARK_COUNT_SCALE };
const CAP = POJEMNOSC_3D;
const TOTAL = SLOTY_3D * CAP;
export const DAWNA_ZDARZENIA = 128;
export const DAWNA_ISKRY = 1 << 15;
export const DAWNA_ZGLOSZENIA_ISKIER = 48;
/** Podkrok ciała miękkiego i fali [s] (jak dawna pula). */
export const DAWNA_PODKROK = 1 / 480;
export const DAWNA_MAKS_PODKROKOW = 16;
/** Bok mapy sześcianu kształtu z pasem (`ksztalt.js`: N = 24 → M = 26). */
export const DAWNA_M = 26;
const TAB = 6 * DAWNA_M * DAWNA_M;

/** Blok slotu: `SLOT_D_VEC4` × vec4. */
export const SLOT_D_VEC4 = 16;
export const SLOT_D = Object.freeze({
  POS: 0,              // przesunięcie ramy okrętu od początku siatek xyz, indeks modelu
  R0: 1, R1: 2, R2: 3, // wiersze obrotu ramy M
  LOOK: 4,             // barwa rgb (liniowa), życie (HP / max)
  GEOM: 5,             // odstęp płytek, —, —, slot żywy (0/1)
  SOFT: 6,             // K [1/s²], tłumienie, gojenie wgniecenia, powrót sprężysty (czynniki na podkrok)
  SOFT2: 7,            // granica płynięcia [j.], największe przesunięcie [j.], dyfuzja żaru, dyfuzja energii (na podkrok)
  WAVE: 8,             // c² fali, tłumienie γ, sztywność k, |h| maks.
  SHAT: 9,             // pęknięcie: punkt ramy M xyz, chwila startu
  SHATK: 10,           // prędkość czoła, rozrzut oderwania, wyprzedzenie szwów, barwa pęknięcia (0/1)
  FLAGS: 11,           // odrastanie dozwolone, czoło rozruchu / gaszenia w t (−1 brak), siła czoła, zerowanie (0 / 1 / 2)
  MISC: 12,            // epoka slotu (iskry starsze gasną), liczba płytek, średni promień pola, słabe pole (0..1)
  HARD: 13,            // próg przeciążenia (energia × twardość), wł. pęknięcia (0/1), pokaż tarczę (0..1), —
  CEN: 14,             // środek kształtu (rama M) xyz, —
  EXT: 15              // połowy wymiarów kształtu e xyz, odstęp pola od kadłuba
});

// Pokazana tarcza: strojenie jak `SHIELD_TUNING.field` dawnej gry (`shield3D.js`).
export const DAWNA_POLE = {
  limb: 1, limbWidth: 4, limbPx: 1.3, rim: 1, lattice: 1, flow: 1, flowSpeed: 1, twinkle: 1, sheen: 1, lens: 1, hullTint: 1,
  ripple: 1, rippleRate: 1, shimmer: 0.12
};

const sstepDown = (a, b, x) => float(1.0).sub(smoothstep(b, a, x));

// Baza styczna płytki z normalnej (deterministyczna; ta sama w każdym kernelu i shaderze): t1 ⟂ n, t2 = n × t1.
function bazaStyczna(n) {
  const up = select(abs(n.z).lessThan(0.9), vec3(0.0, 0.0, 1.0), vec3(1.0, 0.0, 0.0));
  const t1 = normalize(cross(up, n)).toVar();
  const t2 = cross(n, t1).toVar();
  return [t1, t2];
}

export class PulaTarczDawnych3D {
  /** `tilesB`, `dziuryB` — bufory geometrii płytek i bitów dziur puli uproszczonej (`ShieldPool3D`). */
  constructor(tilesB, dziuryB) {
    this.tilesB = tilesB; this.dziuryB = dziuryB;
    const SV = SLOT_D_VEC4;
    const U = this.U = {
      time: uniform(0), dt: uniform(1 / 60), h: uniform(DAWNA_PODKROK),
      heatK: uniform(1), stressK: uniform(1), eCoolK: uniform(1),
      kick: uniform(1), reach: uniform(1.4), heatGain: uniform(2.2), flashGain: uniform(3.0),
      heatPeak: uniform(3.2), stressGain: uniform(1.2), gap: uniform(0.1), spec: uniform(1.0),
      dispScale: uniform(1.0), normalGain: uniform(1.0),
      lightDir: uniform(new THREE.Vector3(-0.45, 0.55, 0.7).normalize()),
      frontGlow: uniform(1), refr: uniform(1.0), hullGlow: uniform(1),
      shatV: uniform(new THREE.Vector4(0, 0, 0, 0)), shatL: uniform(new THREE.Vector4(0, 0, 0, 0)),
      shatD: uniform(new THREE.Vector4(0, 0, 0, 0)), shatC: uniform(new THREE.Vector4(0, 0, 0, 0)),
      evCount: uniform(0, 'int'),
      sparkGain: uniform(1), sparkMinPx: uniform(1.3),
      spCount: uniform(0, 'int'), spSeed: uniform(0), spOd: uniform(0, 'int'),
      fieldA: uniform(new THREE.Vector4(1, 4, 1.3, 1)), fieldB: uniform(new THREE.Vector4(1, 1, 1, 1)),
      fieldC: uniform(new THREE.Vector4(1, 1, 1, 0.12))
    };
    this.slotData = Array.from({ length: SLOTY_3D * SV }, () => new THREE.Vector4(0, 0, 0, 0));
    this.aktData = Array.from({ length: SLOTY_3D }, () => new THREE.Vector4(0, 0, 0, 0));
    const P = uniformArray(this.slotData, 'vec4').setName('tarczeDawneSloty');
    const ACT = uniformArray(this.aktData, 'vec4').setName('tarczeDawneAktywne');
    const prm = (slot, i) => vec4(P.element(slot.mul(SV).add(i)));
    this.evA = Array.from({ length: DAWNA_ZDARZENIA }, () => new THREE.Vector4(0, 0, 0, 0));
    this.evB = Array.from({ length: DAWNA_ZDARZENIA }, () => new THREE.Vector4(0, 0, 0, 0));
    const EA = uniformArray(this.evA, 'vec4').setName('tarczeDawneEvA');
    const EB = uniformArray(this.evB, 'vec4').setName('tarczeDawneEvB');
    this._evN = 0;

    const TILES = tilesB, DZ = dziuryB;
    const NBR = this.nbrB = instancedArray(MODELE_3D * CAP * 6, 'int');
    NBR.value.array.fill(-1);
    const RB = this.rbB = instancedArray(MODELE_3D * TAB, 'float');
    // Ciało miękkie: przyczepiona (przesunięcie w bazie stycznej xy, prędkość xy) / odłamek (prędkość xyz ramy M, obrót).
    const defA = instancedArray(TOTAL, 'vec4'), defB = instancedArray(TOTAL, 'vec4');
    // Żar, stres, wgniecenie xy / odłamek: żar, życie [s], rodzaj (1 odłamek, 2 pył), —.
    const heatA = instancedArray(TOTAL, 'vec4'), heatB = instancedArray(TOTAL, 'vec4');
    // Fala i energia: h, dh/dt, E, w (1 — przyczepiona, −1 — oderwana, 0 — brak płytki).
    const waveA = this.waveA = instancedArray(TOTAL, 'vec4'), waveB = instancedArray(TOTAL, 'vec4');
    const stB = instancedArray(TOTAL, 'vec4');     // wiek oderwania (< 0 przyczepiona), wzrost, błysk, —
    const poseB = instancedArray(TOTAL, 'vec4');   // przesunięcie xyz ramy M, wiek lotu (0 = przyczepiona)
    const lookB = instancedArray(TOTAL, 'vec4');   // przyczepiona: żar, stres, błysk, wzrost; odłamek: żar, życie, rodzaj, obrót
    const tiltB = instancedArray(TOTAL, 'vec4');   // gradient fali (baza styczna) xy, h, E / próg
    this._gpuOnly = [defA, defB, heatA, heatB, waveA, waveB, stB, poseB, lookB, tiltB];

    const slotOf = (id) => int(id).div(int(CAP));
    // wątek kernela → wpis puli: kernele idą tylko po AKTYWNYCH slotach (`ustawAktywne`, dispatch n × CAP — `renderer.compute(…,
    // n · CAP)`), wątek k · CAP + płytka → slot ACT[k] (jak instancje rysunku); slotów bez tarczy nie dotyka żaden wątek
    const idAkt = () => { const ii = int(instanceIndex); const k = ii.div(CAP); return int(ACT.element(k).x).mul(CAP).add(ii.sub(k.mul(CAP))); };
    const tileOf = (id, slot) => int(id).sub(slot.mul(CAP));
    const baseOf = (model, tile) => model.mul(CAP).add(tile).mul(PLYTKA_VEC4);
    const nbrBase = (model, tile) => model.mul(CAP).add(tile).mul(6);

    // R'(kierunek ścieśniony) — mapa sześcianu kształtu modelu (`promienScisniety` w `ksztalt.js`), dwuliniowo, wklejana.
    const N = DAWNA_M - 2, M = DAWNA_M;
    const promienRB = (model, d) => {
      const ax = abs(d.x), ay = abs(d.y), az = abs(d.z);
      const jX = step(ay, ax).mul(step(az, ax)).toVar();
      const jY = jX.oneMinus().mul(step(az, ay)).toVar();
      const jZ = jX.oneMinus().mul(jY.oneMinus()).toVar();
      const m = max(ax.mul(jX).add(ay.mul(jY)).add(az.mul(jZ)), 1e-6).toVar();
      const p = d.x.mul(jX).add(d.y.mul(jY)).add(d.z.mul(jZ));
      const uu = d.y.mul(jX).add(d.z.mul(jY)).add(d.x.mul(jZ)).div(m);
      const vv = d.z.mul(jX).add(d.x.mul(jY)).add(d.y.mul(jZ)).div(m);
      const f = jY.mul(2.0).add(jZ.mul(4.0)).add(select(p.lessThan(0.0), float(1.0), float(0.0))).toVar();
      const fx = clamp(uu.add(1.0).mul(0.5 * N).add(0.5), 0.0, N + 0.999).toVar();
      const fy = clamp(vv.add(1.0).mul(0.5 * N).add(0.5), 0.0, N + 0.999).toVar();
      const i0 = floor(fx), j0 = floor(fy);
      const tx = fx.sub(i0), ty = fy.sub(j0);
      const o = model.mul(TAB).add(int(f).mul(M).add(int(j0)).mul(M).add(int(i0))).toVar();
      const r00 = RB.element(o), r10 = RB.element(o.add(1)), r01 = RB.element(o.add(M)), r11 = RB.element(o.add(M + 1));
      const a0 = mix(r00, r10, tx), a1 = mix(r01, r11, tx);
      return mix(a0, a1, ty);
    };
    this._promienRB = promienRB;

    // Prądy energii pokazanej tarczy: szum tile2D w odstępach siatki, w 3D — trzy rzuty ważone normalną (jak dawna fieldFlow).
    const noiseTex = this.noiseTex = fxNoise.tile2D();
    const fieldFlow = (p3, n3, cell) => {
      const tt = U.time.mul(U.fieldC.z);
      const sk = max(cell, 1.0).mul(34.0);
      const w = abs(n3).toVar();
      const ws = w.div(max(w.x.add(w.y).add(w.z), 1e-3));
      const plaszcz = (q) => {
        const a = texture(noiseTex, q.add(vec2(tt.mul(0.055), tt.mul(0.02))), float(0.0)).r;
        const b = texture(noiseTex, q.mul(1.9).add(vec2(tt.mul(-0.036), tt.mul(0.06)).add(0.37)), float(0.0)).g;
        return a.mul(0.6).add(b.mul(0.4));
      };
      const v = plaszcz(p3.yz.div(sk)).mul(ws.x).add(plaszcz(p3.zx.div(sk)).mul(ws.y)).add(plaszcz(p3.xy.div(sk)).mul(ws.z));
      return smoothstep(0.42, 0.86, v);
    };

    // ── Zerowanie slotów z flagą (przydział, zgaszenie) ───────────────────────────────────────────────────────────
    this.kReset = Fn(() => {
      const id = idAkt().toVar();
      const slot = slotOf(id).toVar();
      const mode = prm(slot, SLOT_D.FLAGS).w.toVar();
      If(mode.greaterThan(0.5), () => {
        const tile = tileOf(id, slot);
        const present = float(tile).add(0.5).lessThan(prm(slot, SLOT_D.MISC).y).toVar();
        const s = vec4(stB.element(id)).toVar();
        If(mode.lessThan(2.5).or(s.x.lessThan(0.0)), () => {
          const grown = select(mode.lessThan(1.5), float(1.0), float(0.0));
          defA.element(id).assign(vec4(0));
          heatA.element(id).assign(vec4(0));
          waveA.element(id).assign(vec4(0.0, 0.0, 0.0, select(present, float(1.0), float(0.0))));
          stB.element(id).assign(vec4(-1.0, grown, 0.0, 0.0));
          poseB.element(id).assign(vec4(0));
          lookB.element(id).assign(vec4(0.0, 0.0, 0.0, grown));
          tiltB.element(id).assign(vec4(0));
        });
      });
    })().compute(TOTAL);

    // ── Zdarzenia klatki: krater (ciało miękkie), żar, błysk rdzenia, impuls fali, energia ──────────────────────────
    const kInject = Fn(() => {
      const id = idAkt().toVar();
      const slot = slotOf(id).toVar();
      const geom = prm(slot, SLOT_D.GEOM).toVar();
      const w = vec4(waveA.element(id)).toVar();
      If(geom.w.greaterThan(0.5).and(w.w.greaterThan(0.5)), () => {
        const model = int(prm(slot, SLOT_D.POS).w).toVar();
        const b0 = baseOf(model, tileOf(id, slot)).toVar();
        const r = vec4(TILES.element(b0)).toVar();
        const nr = vec4(TILES.element(b0.add(1))).toVar();
        const [t1, t2] = bazaStyczna(nr.xyz);
        const s = vec4(stB.element(id)).toVar();
        const dv = vec2(0).toVar();
        const dh = float(0).toVar(), fl = float(0).toVar(), dwv = float(0).toVar(), dE = float(0).toVar();
        const cell = geom.x.toVar();
        Loop({ start: 0, end: U.evCount, type: 'int', condition: '<', name: 'ev' }, ({ ev }) => {
          const b = vec4(EB.element(ev)).toVar();
          If(int(b.y).equal(slot), () => {
            const a = vec4(EA.element(ev)).toVar();
            const off3 = r.xyz.sub(a.xyz).toVar();
            const d2 = dot(off3, off3).toVar();
            const rr = b.w.mul(U.reach).toVar();       // promień zdarzenia w b.w (a.w — impuls)
            const r2 = rr.mul(rr).toVar();
            If(d2.lessThan(r2.mul(9.0)), () => {
              const g = exp(d2.div(r2).negate());
              const dd = sqrt(d2);
              // krater: wypchnięcie płytki od punktu w płaszczyźnie stycznej (b.z = 1 — sama fala, bez krateru)
              const off = vec2(dot(off3, t1), dot(off3, t2)).toVar();
              const ol = max(length(off), 1e-3);
              dv.addAssign(off.div(ol).mul(abs(a.w).mul(dd.div(rr)).mul(g).mul(2.33)).mul(b.z.oneMinus()));
              const q2 = d2.div(b.w.mul(b.w));
              dh.addAssign(b.x.mul(exp(q2.negate())));
              fl.addAssign(b.x.mul(exp(q2.div(0.16).negate())));
              const rf = max(b.w, cell.mul(0.8));
              const gf = exp(d2.div(rf.mul(rf)).negate());
              dwv.addAssign(a.w.mul(gf));
              dE.addAssign(b.x.mul(gf));
            });
          });
        });
        const dA = vec4(defA.element(id)).toVar();
        defA.element(id).assign(vec4(dA.xy, dA.zw.add(dv.mul(U.kick))));
        const hA = vec4(heatA.element(id)).toVar();
        heatA.element(id).assign(vec4(min(hA.x.add(dh.mul(U.heatGain)), 1.6), hA.y, hA.z, hA.w));
        stB.element(id).assign(vec4(s.x, s.y, min(s.z.add(fl.mul(U.flashGain)), 1.0), s.w));
        waveA.element(id).assign(vec4(w.x, clamp(w.y.add(dwv), -6000.0, 6000.0), min(w.z.add(dE), 12.0), w.w));
      });
    })().compute(TOTAL);

    // ── Podkrok: ciało miękkie, fala, dyfuzja energii — jak dawna pula, w bazach stycznych płytek ─────────────────
    // Przesunięcia sąsiada (jego baza) → baza płytki: v3 = t1j·x + t2j·y, potem rzut na t1, t2.
    const makeStep = (dS, dD, hS, hD, wS, wD) => Fn(() => {
      const id = idAkt().toVar();
      const slot = slotOf(id).toVar();
      const geom = prm(slot, SLOT_D.GEOM).toVar();
      If(geom.w.greaterThan(0.5), () => {
        const me = vec4(dS.element(id)).toVar();
        const hm = vec4(hS.element(id)).toVar();
        const wm = vec4(wS.element(id)).toVar();
        const model = int(prm(slot, SLOT_D.POS).w).toVar();
        const tile = tileOf(id, slot).toVar();
        const sBase = slot.mul(CAP).toVar();
        const nb0 = nbrBase(model, tile).toVar();
        If(wm.w.greaterThan(0.5), () => {
          const soft = prm(slot, SLOT_D.SOFT).toVar();
          const soft2 = prm(slot, SLOT_D.SOFT2).toVar();
          const wave = prm(slot, SLOT_D.WAVE).toVar();
          const cell = geom.x.toVar();
          const K = soft.x.toVar();
          const b0 = baseOf(model, tile).toVar();
          const r = vec4(TILES.element(b0)).toVar();
          const nr = vec4(TILES.element(b0.add(1))).toVar();
          const tsw = float(TILES.element(b0.add(2)).w).toVar();
          const [t1, t2] = bazaStyczna(nr.xyz);
          const F = vec2(0).toVar();
          const nAct = float(0).toVar(), nNb = float(0).toVar();
          const strain = float(0).toVar();
          const hSum = float(0).toVar(), nHeat = float(0).toVar();
          const lapH = float(0).toVar(), lapE = float(0).toVar();
          Loop({ start: 0, end: 6, type: 'int', condition: '<', name: 'nb' }, ({ nb }) => {
            const jl = int(NBR.element(nb0.add(nb))).toVar();
            If(jl.greaterThanEqual(int(0)), () => {
              nNb.addAssign(1.0);
              const j = sBase.add(jl).toVar();
              const wj = vec4(wS.element(j)).toVar();
              const bj = baseOf(model, jl).toVar();
              const rj = vec4(TILES.element(bj)).toVar();
              const e3 = rj.xyz.sub(r.xyz).toVar();
              const eRest = vec2(dot(e3, t1), dot(e3, t2)).toVar();
              If(wj.w.greaterThan(0.5), () => {
                const nj = vec3(TILES.element(bj.add(1)).xyz).toVar();
                const [u1, u2] = bazaStyczna(nj);
                const o = vec4(dS.element(j)).toVar();
                const hj = vec4(hS.element(j)).toVar();
                const przen = (v) => { const v3 = u1.mul(v.x).add(u2.mul(v.y)); return vec2(dot(v3, t1), dot(v3, t2)); };
                const oXY = przen(o.xy).toVar(), oV = przen(o.zw).toVar(), hjPl = przen(hj.zw).toVar();
                const e = eRest.add(hjPl).sub(hm.zw).toVar();
                const Lr = max(length(e), 1e-3).toVar();
                const dir = e.div(Lr).toVar();
                const perp = vec2(dir.y.negate(), dir.x).toVar();
                const a = eRest.add(oXY).sub(me.xy).toVar();
                const proj = max(dot(a, dir), Lr.mul(0.22)).toVar();
                const diff = proj.sub(Lr).toVar();
                const fm = diff.mul(K).mul(select(diff.lessThan(0.0), float(3.2), float(0.9)));
                const lat = dot(a, perp);
                const bulgeOn = diff.lessThan(Lr.mul(-0.12)).and(proj.greaterThan(Lr.mul(0.45)));
                const bulgeMag = min(diff.negate().mul(K).mul(0.8), Lr.mul(K).mul(0.45));
                const bulge = select(bulgeOn, perp.mul(select(lat.lessThan(0.0), float(-1.0), float(1.0))).mul(bulgeMag), vec2(0.0));
                const dvv = oV.sub(me.zw);
                F.addAssign(dir.mul(fm).add(bulge).add(dir.mul(dot(dvv, dir).mul(14.0))).add(perp.mul(dot(dvv, perp).mul(7.0))));
                nAct.addAssign(1.0);
                strain.assign(max(strain, abs(diff).div(Lr)));
                hSum.addAssign(hj.x);
                nHeat.addAssign(1.0);
                lapH.addAssign(wj.x.sub(wm.x));
                lapE.addAssign(wj.z.sub(wm.z));
              }).Else(() => {
                // sąsiad odpadł (przebicie, pęknięcie): dziura — fala odbija się, energia płynie dalej
                lapH.subAssign(wm.x);
                lapE.addAssign(wj.z.sub(wm.z));
              });
            });
          });
          const hstep = U.h;
          const Fn2 = F.div(sqrt(max(nAct, 1.0)));
          const v = me.zw.add(Fn2.mul(hstep)).mul(soft.y).toVar();
          v.assign(select(nAct.lessThan(2.0), v.mul(0.5), v));
          const vl = length(v);
          v.assign(select(vl.greaterThan(2400.0), v.mul(float(2400.0).div(max(vl, 1e-3))), v));
          const pl = hm.zw.mul(mix(soft.z, float(1.0), saturate(hm.x).mul(0.7))).toVar();
          const d = me.xy.add(v.mul(hstep)).toVar();
          d.assign(pl.add(d.sub(pl).mul(soft.w)));
          const dl = length(d).toVar();
          d.assign(select(dl.greaterThan(soft2.y), d.mul(soft2.y.div(max(dl, 1e-3))), d));
          const el = d.sub(pl).toVar();
          const ell = length(el);
          pl.assign(select(ell.greaterThan(soft2.x), d.sub(el.mul(soft2.x.div(max(ell, 1e-3)))), pl));
          const hMean = select(nHeat.greaterThan(0.5), hSum.div(max(nHeat, 1.0)), hm.x);
          const hN = hm.x.add(hMean.sub(hm.x).mul(soft2.z)).mul(U.heatK);
          const sNow = max(strain.div(0.15), length(d).div(cell.mul(0.6)));
          const sN = max(hm.y.mul(U.stressK), min(sNow, 2.0));
          // laplasjan po sąsiadach: 4 / (n · d²) · Σ(h_j − h) (siatka trójkątna n = 6: 2 / (3d²) — dawna pula)
          const nn = max(nNb, 1.0);
          const lap = lapH.mul(4.0).div(nn.mul(cell.mul(cell)));
          const fl = prm(slot, SLOT_D.FLAGS);
          const sw = tsw.sub(fl.y).div(0.06);
          const fSweep = select(fl.y.greaterThanEqual(0.0), fl.z.mul(exp(sw.mul(sw).negate())), float(0.0));
          const vh = wm.y.add(wave.x.mul(lap).sub(wave.y.mul(wm.y)).sub(wave.z.mul(wm.x)).add(fSweep).mul(hstep));
          const hh = clamp(wm.x.add(vh.mul(hstep)), wave.w.negate(), wave.w);
          const E = clamp(wm.z.add(lapE.mul(soft2.w).mul(float(6.0).div(nn))).mul(U.eCoolK), 0.0, 12.0);
          dD.element(id).assign(vec4(d, v));
          hD.element(id).assign(vec4(hN, sN, pl));
          wD.element(id).assign(vec4(hh, clamp(vh, -6000.0, 6000.0), E, wm.w));
        }).Else(() => {
          dD.element(id).assign(me);
          hD.element(id).assign(hm);
          // oderwana płytka (dziura w polu): bez fali, energia dyfunduje po sąsiadach i stygnie
          const lapE = float(0).toVar(), nn = float(0).toVar();
          If(wm.w.lessThan(-0.5), () => {
            Loop({ start: 0, end: 6, type: 'int', condition: '<', name: 'eb' }, ({ eb }) => {
              const jl = int(NBR.element(nb0.add(eb))).toVar();
              If(jl.greaterThanEqual(int(0)), () => { lapE.addAssign(wS.element(sBase.add(jl)).z.sub(wm.z)); nn.addAssign(1.0); });
            });
          });
          const E = clamp(wm.z.add(lapE.mul(prm(slot, SLOT_D.SOFT2).w).mul(float(6.0).div(max(nn, 1.0)))).mul(U.eCoolK), 0.0, 12.0);
          wD.element(id).assign(vec4(0.0, 0.0, select(wm.w.lessThan(-0.5), E, wm.z), wm.w));
        });
      });
    })().compute(TOTAL);
    const stepAB = makeStep(defA, defB, heatA, heatB, waveA, waveB);
    const stepBA = makeStep(defB, defA, heatB, heatA, waveB, waveA);

    // ── Stany płytek (raz na klatkę): oderwanie przy pęknięciu i w dziurze rdzenia, lot odłamka, powrót, odrastanie ─
    const kStates = Fn(() => {
      const id = idAkt().toVar();
      const slot = slotOf(id).toVar();
      const geom = prm(slot, SLOT_D.GEOM).toVar();
      const tile = tileOf(id, slot).toVar();
      If(geom.w.greaterThan(0.5).and(float(tile).add(0.5).lessThan(prm(slot, SLOT_D.MISC).y)), () => {
        const model = int(prm(slot, SLOT_D.POS).w).toVar();
        const b0 = baseOf(model, tile).toVar();
        const r = vec4(TILES.element(b0)).toVar();
        const nr = vec4(TILES.element(b0.add(1))).toVar();
        const tsw = float(TILES.element(b0.add(2)).w).toVar();
        const [t1, t2] = bazaStyczna(nr.xyz);
        const s = vec4(stB.element(id)).toVar();
        const dd = vec4(defA.element(id)).toVar();
        const hh = vec4(heatA.element(id)).toVar();
        const ww = vec4(waveA.element(id)).toVar();
        const fp = vec4(poseB.element(id)).toVar();
        const sh = prm(slot, SLOT_D.SHAT).toVar();
        const shk = prm(slot, SLOT_D.SHATK).toVar();
        const fl = prm(slot, SLOT_D.FLAGS).toVar();
        const cen = prm(slot, SLOT_D.CEN).toVar();
        const dt = U.dt;
        const shOn = prm(slot, SLOT_D.HARD).y.greaterThan(0.5).toVar();
        const distS = length(r.xyz.sub(sh.xyz)).toVar();
        const seed = nr.w.toVar();       // ziarno płytki 0…1 jak dawne `r.w` (shieldHash12 traci rozdzielczość przy dużych wejściach)
        const tReach = sh.w.add(distS.div(max(shk.x, 1.0)));
        const tDetach = tReach.add(shieldHash12(vec2(seed.mul(71.0), 5.1)).mul(shk.y));
        const hitS = shOn.and(U.time.greaterThanEqual(tDetach)).toVar();
        const sweepOK = fl.y.lessThan(0.0).or(tsw.lessThan(fl.y));
        const regrow = fl.x.greaterThan(0.5).and(sweepOK).toVar();
        const h1 = shieldHash12(vec2(seed.mul(311.0), sh.w.mul(0.37).add(1.0))).toVar();
        const h2 = shieldHash12(vec2(seed.mul(173.0).add(5.0), sh.w.mul(0.53).add(2.0))).toVar();
        const h3 = shieldHash12(vec2(seed.mul(59.0).add(9.0), sh.w.mul(0.71).add(3.0))).toVar();
        // dziura przebicia z RDZENIA (bit binu płytki) — wynik gry liczy CPU, obraz tylko go pokazuje
        const bin = int(r.w).toVar();
        const slowo = uint(DZ.element(slot.mul(SLOWA_DZIUR).add(bin.shiftRight(5)))).toVar();
        const dziura = slowo.shiftRight(uint(bin.bitAnd(31))).bitAnd(uint(1)).equal(uint(1)).toVar();
        const hitB = dziura.and(shOn.not()).toVar();
        const d3 = t1.mul(dd.x).add(t2.mul(dd.y)).toVar();
        If(s.x.lessThan(0.0), () => {
          If(hitS, () => {
            const SV = U.shatV, SL = U.shatL, SD = U.shatD, SC = U.shatC;
            const near = exp(distS.div(max(SV.y, 1.0)).negate()).toVar();
            const shard = shieldHash12(vec2(seed.mul(211.0), 7.3)).lessThan(SC.z.mul(mix(float(0.75), float(1.9), near))).toVar();
            const away = r.xyz.sub(sh.xyz).div(max(distS, 1.0));
            const radial = normalize(r.xyz.sub(cen.xyz).add(vec3(1e-3, 0.0, 0.0)));
            const sp = SC.w.mul(h1.mul(0.7).add(0.65)).mul(select(shard, float(1.0), SD.z)).toVar();
            const v3 = away.mul(near.mul(SV.x)).add(radial.mul(SV.z)).add(nr.xyz.mul(SV.z.mul(0.6)))
              .add(t1.mul(h2.sub(0.5)).add(t2.mul(h3.sub(0.5))).add(nr.xyz.mul(h1.mul(0.5))).mul(SV.w.mul(2.0))).mul(sp);
            const hl = shieldHash12(vec2(seed.mul(131.0), 2.9));
            const life = select(shard, mix(SL.x, SL.y, hl), mix(SL.z, SL.w, hl));
            fp.assign(vec4(d3, 1e-4));
            dd.assign(vec4(v3, h2.sub(0.5).mul(SD.y.mul(2.0)).mul(select(shard, float(1.0), float(0.4)))));
            s.assign(vec4(0.0, s.y, 0.0, 1.0));
            hh.assign(vec4(max(hh.x, 0.8), life, select(shard, float(1.0), float(2.0)), 0.0));
            ww.assign(vec4(0.0, 0.0, ww.z, -1.0));
          }).ElseIf(hitB, () => {
            // przebicie: wyrzut wzdłuż normalnej z ruchem płytki (jak dawna pula)
            const sp = h1.mul(0.8).add(0.6).mul(260.0);
            const v3 = t1.mul(dd.z).add(t2.mul(dd.w)).mul(0.6).add(nr.xyz.mul(sp.mul(0.55))).add(t1.mul(h2.sub(0.5)).add(t2.mul(h3.sub(0.5))).add(nr.xyz.mul(h1.mul(0.5))).mul(160.0));
            fp.assign(vec4(d3, 1e-4));
            dd.assign(vec4(v3, h2.sub(0.5).mul(16.0)));
            s.assign(vec4(0.0, s.y, 0.0, 0.0));
            hh.assign(vec4(max(hh.x, 1.0), 1.25, 0.0, 0.0));
            ww.assign(vec4(0.0, 0.0, ww.z, -1.0));
          }).Else(() => {
            const grow = select(regrow, dt.div(0.35), float(0.0));
            s.assign(vec4(s.x, min(s.y.add(grow), 1.0), s.z.mul(exp(dt.mul(-11.0))), s.w));
            ww.assign(vec4(ww.xyz, 1.0));
          });
        }).Else(() => {
          const age = s.x.add(dt).toVar();
          const nv = dd.xyz.mul(exp(dt.mul(select(hh.z.greaterThan(0.5), U.shatD.x, float(0.9))).negate())).toVar();
          fp.assign(vec4(fp.xyz.add(nv.mul(dt)), age));
          dd.assign(vec4(nv, dd.w));
          hh.assign(vec4(hh.x.mul(exp(dt.mul(-1.6))), hh.y, hh.z, 0.0));
          // powrót: odłamek zgasł, tarcza aktywna (za czołem rozruchu), pęknięcie skończone, dziura rdzenia zamknięta
          If(regrow.and(age.greaterThan(max(hh.y, 0.05))).and(shOn.not()).and(dziura.not()), () => {
            s.assign(vec4(-1.0, h2.mul(-0.9), 0.0, 0.0));
            fp.assign(vec4(0.0));
            dd.assign(vec4(0.0));
            hh.assign(vec4(0.0));
            ww.assign(vec4(0.0, 0.0, ww.z, 1.0));
          }).Else(() => {
            s.assign(vec4(age, s.y, s.z, s.w));
            ww.assign(vec4(ww.xyz, -1.0));
          });
        });
        stB.element(id).assign(s);
        defA.element(id).assign(dd);
        heatA.element(id).assign(hh);
        waveA.element(id).assign(ww);
        const dNow = t1.mul(dd.x).add(t2.mul(dd.y));
        poseB.element(id).assign(select(s.x.lessThan(0.0), vec4(dNow, 0.0), vec4(fp.xyz, max(s.x, 1e-4))));
      });
    })().compute(TOTAL);

    // ── Wygląd (raz na klatkę): dane rysunku, poświata szwów przed czołem pęknięcia, gradient fali ─────────────────
    const kLook = Fn(() => {
      const id = idAkt().toVar();
      const slot = slotOf(id).toVar();
      const geom = prm(slot, SLOT_D.GEOM).toVar();
      const tile = tileOf(id, slot).toVar();
      If(geom.w.greaterThan(0.5).and(float(tile).add(0.5).lessThan(prm(slot, SLOT_D.MISC).y)), () => {
        const model = int(prm(slot, SLOT_D.POS).w).toVar();
        const b0 = baseOf(model, tile).toVar();
        const r = vec4(TILES.element(b0)).toVar();
        const nr = vec4(TILES.element(b0.add(1))).toVar();
        const s = vec4(stB.element(id)).toVar();
        const dd = vec4(defA.element(id)).toVar();
        const hh = vec4(heatA.element(id)).toVar();
        const ww = vec4(waveA.element(id)).toVar();
        const sh = prm(slot, SLOT_D.SHAT).toVar();
        const shk = prm(slot, SLOT_D.SHATK).toVar();
        const cell = geom.x.toVar();
        const thr = max(prm(slot, SLOT_D.HARD).x, 0.05).toVar();
        const shOn = prm(slot, SLOT_D.HARD).y.greaterThan(0.5);
        const seed = nr.w.toVar();       // ziarno płytki 0…1 jak dawne `r.w` (shieldHash12 traci rozdzielczość przy dużych wejściach)
        If(s.x.lessThan(0.0), () => {
          const distS = length(r.xyz.sub(sh.xyz));
          const since = U.time.sub(sh.w.add(distS.div(max(shk.x, 1.0)))).toVar();
          const lead = shk.z.mul(shieldHash12(vec2(seed.mul(43.0), 8.2)).mul(0.8).add(0.6));
          const preVar = shieldHash12(vec2(seed.mul(29.0), 6.6)).mul(0.7).add(0.6);
          const pre = select(shOn, smoothstep(lead.negate(), 0.0, since)
            .mul(float(1.0).sub(smoothstep(0.0, shk.y.add(0.02), since).mul(0.4))).mul(preVar), float(0.0));
          // gradient fali w bazie stycznej: 2 / (n · d²) · Σ e·(h_j − h); brzeg i dziury h = 0
          const [t1, t2] = bazaStyczna(nr.xyz);
          const g = vec2(0).toVar();
          const nNb = float(0).toVar();
          const sBase = slot.mul(CAP).toVar();
          const nb0 = nbrBase(model, tile).toVar();
          Loop({ start: 0, end: 6, type: 'int', condition: '<', name: 'gb' }, ({ gb }) => {
            const jl = int(NBR.element(nb0.add(gb))).toVar();
            If(jl.greaterThanEqual(int(0)), () => {
              const wj = vec4(waveA.element(sBase.add(jl))).toVar();
              const hj = select(wj.w.greaterThan(0.5), wj.x, float(0.0));
              const e3 = vec3(TILES.element(baseOf(model, jl)).xyz).sub(r.xyz);
              g.addAssign(vec2(dot(e3, t1), dot(e3, t2)).mul(hj.sub(ww.x)));
              nNb.addAssign(1.0);
            });
          });
          lookB.element(id).assign(vec4(hh.x, hh.y.add(pre), s.z, s.y));
          tiltB.element(id).assign(vec4(g.mul(2.0).div(max(nNb, 1.0).mul(cell.mul(cell))), ww.x, ww.z.div(thr)));
        }).Else(() => {
          lookB.element(id).assign(vec4(hh.x, hh.y, hh.z, dd.w));
          tiltB.element(id).assign(vec4(0.0, 0.0, 0.0, ww.z.div(thr)));
        });
      });
    })().compute(TOTAL);

    this._groups = [];
    for (let k = 0; k <= DAWNA_MAKS_PODKROKOW; k += 2) {
      const arr = [kInject];
      for (let m = 0; m < k; m++) arr.push(m % 2 === 0 ? stepAB : stepBA);
      arr.push(kStates, kLook);
      this._groups[k] = arr;
    }
    this._kernels = [this.kReset, kInject, stepAB, stepBA, kStates, kLook];

    // ── Rysunek płytek (warstwa tarcz) ────────────────────────────────────────────────────────────────────────────
    // Wierzchołki płytki: środek (x = −1, rim 0) i narożniki k (x = k, rim 1); geometria wspólna z pulą uproszczoną.
    const vL = varyingProperty('vec4', 'v_tdLook');     // żar, stres, błysk, wzrost (odłamek: żar, życie, rodzaj, obrót)
    const vF = varyingProperty('vec4', 'v_tdFly');      // wiek lotu, lot (0/1), E / próg, rim
    const vG = varyingProperty('vec4', 'v_tdGeo');      // heks lokalny xy, bity rys (6 krawędzi), slot
    const vN = varyingProperty('vec4', 'v_tdN');        // normalna widoku przechylona xyz, pas czoła rozruchu
    const vN0 = varyingProperty('vec4', 'v_tdN0');      // normalna widoku spoczynkowa xyz, bliskość punktu pęknięcia
    const vSA = varyingProperty('vec4', 'v_tdShowA');   // pokazana: prądy, migotanie, zapalenie, zanik
    const vSB = varyingProperty('vec4', 'v_tdShowB');   // pokazana: brzeg (fresnel), odległość od brzegu, pokazanie, —
    const vP = varyingProperty('vec3', 'v_tdPv');       // pozycja widoku

    // Wspólny wierzchołek płytek (rysunek, DIST) — zwraca pozycję klipu; varyingi przypisane przed rozgałęzieniami.
    const tileVertex = (tylkoPoza) => Fn(() => {
      const inst = int(instanceIndex).toVar();
      const k = inst.div(CAP).toVar();
      const tile = inst.sub(k.mul(CAP)).toVar();
      const slot = int(ACT.element(k).x).toVar();
      const id = slot.mul(CAP).add(tile).toVar();
      const pos = prm(slot, SLOT_D.POS).toVar();
      const r0 = prm(slot, SLOT_D.R0).toVar(), r1 = prm(slot, SLOT_D.R1).toVar(), r2 = prm(slot, SLOT_D.R2).toVar();
      const geomV = prm(slot, SLOT_D.GEOM).toVar();
      const flagsV = prm(slot, SLOT_D.FLAGS).toVar();
      const miscV = prm(slot, SLOT_D.MISC).toVar();
      const hardV = prm(slot, SLOT_D.HARD).toVar();
      const shV = prm(slot, SLOT_D.SHAT).toVar();
      const model = int(pos.w).toVar();
      const b0 = baseOf(model, tile).toVar();
      const restA = vec4(TILES.element(b0)).toVar();
      const nrmA = vec4(TILES.element(b0.add(1))).toVar();
      const tsw = float(TILES.element(b0.add(2)).w).toVar();
      const ci = int(max(positionGeometry.x, 0.0)).toVar();
      const C = vec4(TILES.element(b0.add(2).add(ci))).toVar();
      const naroznik = float(step(0.0, positionGeometry.x)).toVar();
      const poseA = vec4(poseB.element(id)).toVar();
      const lookA = vec4(lookB.element(id)).toVar();
      const tiltA = vec4(tiltB.element(id)).toVar();
      const seed = nrmA.w.toVar();
      const jest = float(step(float(tile).add(0.5), miscV.y)).mul(step(0.5, geomV.w)).toVar();
      const isFly = float(step(1e-5, poseA.w)).toVar();
      const n0 = vec3(normalize(nrmA.xyz)).toVar();
      const [t1, t2] = bazaStyczna(n0);
      const gT = t1.mul(tiltA.x).add(t2.mul(tiltA.y));
      const nTilt = vec3(normalize(n0.sub(gT.mul(U.normalGain)))).toVar();
      // widoczność płytki (bez żaru, stresu, błysku i odrastania — zero wielkości)
      const grow = float(saturate(lookA.w)).toVar();
      const forming = grow.mul(grow.oneMinus()).mul(4.0).mul(U.frontGlow);
      const sweepBand = float(select(flagsV.y.greaterThanEqual(0.0), sstepDown(0.07, 0.0, abs(tsw.sub(flagsV.y))), float(0.0)).mul(U.frontGlow)).toVar();
      const stressVis = max(lookA.y.sub(0.3), 0.0).div(0.7);
      const showV = float(hardV.z).toVar();
      const hAppear = shieldHash12(vec2(seed.mul(149.0), 7.7));
      const appearV = float(smoothstep(hAppear.mul(0.72), hAppear.mul(0.72).add(0.28), showV)).toVar();
      const visAtt = lookA.x.sub(0.035).max(0.0).add(stressVis).add(lookA.z).add(forming).add(sweepBand).add(appearV);
      const actV = max(max(lookA.x.mul(4.0), stressVis.mul(2.0)), lookA.z.mul(3.0));
      const gapEff = U.gap.mul(mix(mix(float(1.0), saturate(actV), showV), float(1.0), isFly));
      const flyLife = max(lookA.y, 0.05);
      const flyK = saturate(poseA.w.div(flyLife));
      const flyScale = mix(float(1.0), mix(float(0.7).sub(flyK.mul(0.45)), float(0.92).sub(flyK.mul(0.35)), step(1.5, lookA.z)), step(0.5, lookA.z));
      const shown = select(isFly.greaterThan(0.5), step(poseA.w, flyLife), step(0.004, visAtt));
      const scale = float(mix(grow, flyScale, isFly).mul(gapEff.oneMinus()).mul(shown).mul(jest)).toVar();
      // narożnik względem środka (rzutowany na pole), ściśnięty skalą płytki, w płaszczyźnie przechylonej falą
      const o = vec3(C.xyz.sub(restA.xyz).mul(naroznik).mul(scale)).toVar();
      const oT = o.sub(n0.mul(dot(o, n0)));
      const lift = dot(oT, nTilt).negate().div(max(dot(n0, nTilt), 0.3)).sub(dot(oT, n0));
      o.addAssign(n0.mul(lift.mul(isFly.oneMinus())));
      // odłamek: obrót Rodriguesa wokół osi z ziarna płytki
      const ax = normalize(vec3(shieldHash12(vec2(seed.mul(91.0), 1.0)).sub(0.5), shieldHash12(vec2(seed.mul(37.0), 2.0)).sub(0.5),
        shieldHash12(vec2(seed.mul(53.0), 3.0)).sub(0.5)).add(vec3(0.001)));
      const ang = lookA.w.mul(poseA.w).mul(isFly);
      const c = cos(ang), s = sin(ang);
      const rot = o.mul(c).add(cross(ax, o).mul(s)).add(ax.mul(dot(ax, o)).mul(c.oneMinus()));
      const wave = n0.mul(tiltA.z.mul(U.dispScale)).mul(isFly.oneMinus());
      const L = restA.xyz.add(poseA.xyz).add(wave).add(rot).toVar();
      const p = vec3(dot(r0.xyz, L), dot(r1.xyz, L), dot(r2.xyz, L)).add(pos.xyz).toVar();
      const pv = vec3(modelViewMatrix.mul(vec4(p, 1.0)).xyz).toVar();
      const rotN = (n) => vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n));
      const nvT = vec3(normalize(modelViewMatrix.mul(vec4(rotN(nTilt), 0.0)).xyz)).toVar();
      const nv0 = vec3(normalize(modelViewMatrix.mul(vec4(rotN(n0), 0.0)).xyz)).toVar();
      // pęknięcie: bity rys 6 krawędzi płytki (wspólna krawędź dwóch płytek losuje raz — rysa ciągła przez szew;
      // krawędzie wzdłuż promienia od punktu pęknięcia pękają chętniej)
      const bity = float(0).toVar();
      if (!tylkoPoza) If(shV.w.greaterThanEqual(0.0), () => {
        Loop({ start: 0, end: 6, type: 'int', condition: '<', name: 'kr' }, ({ kr }) => {
          const ca = vec3(TILES.element(b0.add(2).add(kr)).xyz).toVar();
          const cb = vec3(TILES.element(b0.add(2).add(kr.add(1).mod(6))).xyz).toVar();
          const mid = ca.add(cb).mul(0.5).toVar();
          const key = floor(mid.div(geomV.x.mul(0.25)).add(0.5));
          const ed = normalize(cb.sub(ca).add(vec3(1e-4, 0.0, 0.0)));
          const rad = normalize(mid.sub(shV.xyz).add(vec3(1e-3, 0.0, 0.0)));
          const al = abs(dot(ed, rad)).toVar();
          const pCrack = al.mul(al).mul(al.mul(al)).mul(U.shatC.y).add(U.shatC.x);
          const hk = shieldHash12(vec2(dot(key, vec3(0.0731, 0.0517, 0.0613)), dot(key, vec3(0.0419, 0.0883, 0.0277))).add(fract(shV.w.mul(0.123)).mul(37.0)));
          bity.addAssign(step(hk, pCrack).mul(float(1.0).mul(select(kr.equal(0), float(1.0), select(kr.equal(1), float(2.0), select(kr.equal(2), float(4.0),
            select(kr.equal(3), float(8.0), select(kr.equal(4), float(16.0), float(32.0)))))))));
        });
      });
      // pokazana tarcza: prądy energii, migotanie, zanik przy słabym polu (stałe na komórce), brzeg = sylwetka (fresnel)
      const sA = vec4(0.0).toVar();
      const sB = vec4(0.0, 100.0, 0.0, 0.0).toVar();
      If(showV.greaterThan(0.0).and(isFly.lessThan(0.5)), () => {
        const flow = fieldFlow(restA.xyz, n0, geomV.x);
        const hh1 = shieldHash12(vec2(seed.mul(67.0), 4.4));
        const hh2 = shieldHash12(vec2(seed.mul(23.0), 9.1));
        const sn = max(sin(U.time.mul(hh1.mul(0.9).add(0.35)).add(hh2.mul(6.2832))), 0.0).toVar();
        const s2 = sn.mul(sn), s4 = s2.mul(s2), s8 = s4.mul(s4), s16 = s8.mul(s8);
        const tw = s16.mul(s16).mul(s16).mul(step(shieldHash12(vec2(seed.mul(41.0), 2.2)), 0.07)).mul(U.fieldB.z);
        const drop = step(shieldHash12(vec2(seed.mul(31.0), floor(U.time.mul(9.0)).mul(0.37))), miscV.w.mul(0.5));
        sA.assign(vec4(flow.mul(U.fieldB.y), tw, appearV, drop));
        const fres = float(1.0).sub(abs(dot(nv0, normalize(pv.negate()))));
        sB.assign(vec4(fres, 100.0, showV, 0.0));
      });
      vL.assign(lookA);
      vF.assign(vec4(poseA.w, isFly, max(tiltA.w, 0.0), positionGeometry.y));
      const hexA = float(ci).mul(Math.PI / 3).add(Math.PI / 6);
      vG.assign(vec4(vec2(cos(hexA), sin(hexA)).mul(naroznik), bity, float(slot)));
      vN.assign(vec4(nvT, sweepBand));
      vN0.assign(vec4(nv0, exp(length(restA.xyz.sub(shV.xyz)).div(max(U.shatV.y, 1.0)).negate())));
      vSA.assign(sA);
      vSB.assign(sB);
      vP.assign(pv);
      const klip = vec4(cameraProjectionMatrix.mul(vec4(pv, 1.0))).toVar();
      // DIST (cel bez głębi): tylko płytki zwrócone do kamery — trafienie w tylną stronę pola nie wygina kadłuba z przodu
      const przod = tylkoPoza ? float(step(0.0, dot(nv0, pv.negate()))).toVar('tdPrzod') : float(1.0);
      return mix(vec4(2.0, 2.0, 2.0, 1.0), klip, step(1e-6, scale).mul(przod));
    })();

    const breakCol = vec3(1.0, 0.35, 0.22);
    const white = vec3(1.3, 1.15, 1.0);
    // wspólne wartości fragmentu (barwa slotu, żar, stres, rysa na krawędzi)
    const tileShade = () => {
      const lk = vec4(vL).toVar();
      const fF = vec4(vF).toVar();
      const gg = vec4(vG).toVar();
      const slotF = int(gg.w.add(0.5)).toVar();
      const look = prm(slotF, SLOT_D.LOOK).toVar();
      const mixB = prm(slotF, SLOT_D.SHATK).w.toVar();
      const rim = clamp(fF.w, 0.0, 1.0).toVar();
      const edge = smoothstep(0.8, 0.97, rim).toVar();
      const base = mix(vec3(1.0, 0.08, 0.04), look.xyz, look.w).toVar();
      const heat = min(lk.x, 1.1).toVar();
      const hq = heat.mul(heat);
      const I = heat.mul(0.26).add(hq.mul(hq).mul(0.74)).mul(U.heatPeak).toVar();
      const st = min(max(lk.y.sub(0.3), 0.0).div(0.7), 2.2).toVar();
      // krawędź pod fragmentem: kąt w heksie lokalnym → krawędź m między narożnikami m − 1 i m → bit (m − 1) mod 6
      const pg = gg.xy.add(vec2(1.3e-4, 0.7e-4));
      const m = floor(atan(pg.y, pg.x).add(Math.PI / 6).div(Math.PI / 3)).add(6.0).sub(1.0).mod(6.0);
      const bit = floor(gg.z.div(exp(m.mul(Math.LN2))).add(1e-3)).mod(2.0);
      const crack = step(0.5, bit).toVar();
      return { lk, fF, gg, slotF, rim, edge, base, heat, I, st, crack, mixB };
    };

    const mat = this.material = new THREE.MeshBasicNodeMaterial();
    mat.name = 'tarczeDawne/plytki';
    mat.transparent = true; mat.depthWrite = false; mat.depthTest = true;
    mat.side = THREE.DoubleSide; mat.forceSinglePass = true; mat.lights = false; mat.fog = false;
    mat.premultipliedAlpha = false;
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneFactor;
    mat.blendEquationAlpha = THREE.AddEquation; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor;
    mat.vertexNode = tileVertex(false);
    mat.fragmentNode = Fn(() => {
      const { lk, fF, gg, slotF, rim, edge, base, heat, I, st, crack, mixB } = tileShade();
      // pochodna metryki heksa na początku (pułapki 15, 29)
      const fwRim = float(0.0).toVar();
      fwRim.assign(fwidth(rim));
      const flyAge = fF.x.toVar();
      const fly = fF.y.toVar();
      const vE = fF.z.toVar();
      const ramp = mix(base.mul(0.3), base, smoothstep(0.0, 0.3, heat)).toVar();
      ramp.assign(mix(ramp, mix(base, vec3(0.72, 0.9, 1.0), 0.7), smoothstep(0.3, 0.65, heat)));
      ramp.assign(mix(ramp, vec3(1.0, 0.97, 0.93), smoothstep(0.65, 1.0, heat)));
      ramp.assign(mix(ramp, vec3(1.0, 0.45, 0.14), smoothstep(0.6, 1.15, vE).mul(0.85)));
      const body = rim.mul(rim).mul(0.45).add(0.1);
      const heatE = ramp.mul(I).mul(body.add(edge.mul(1.3)));
      const sCol = mix(mix(base, vec3(0.8, 0.93, 1.0), 0.35), breakCol, mixB).toVar();
      const crackK = mix(float(1.0), mix(float(0.2), float(1.35), crack), mixB);
      const stressE = sCol.mul(st.mul(st).mul(0.5).add(st.mul(0.5))).mul(U.stressGain)
        .mul(edge.mul(1.5).mul(crackK).add(mix(float(0.12), float(0.025), mixB)));
      const flashE = vec3(1.0, 0.97, 0.94).mul(lk.z).mul(edge.mul(0.8).add(0.6)).mul(2.6);
      const g = saturate(lk.w);
      const sweepBand = vN.w;
      const formE = sCol.mul(g.mul(g.oneMinus()).mul(4.0).mul(U.frontGlow).add(sweepBand.mul(1.2))).mul(edge);
      // tarcza POKAZANA: siatka jako faktura pola (jak dawna pula; brzeg pola = sylwetka)
      const sA = vec4(vSA).toVar(), sB = vec4(vSB).toVar();
      const cellPx = prm(slotF, SLOT_D.GEOM).x.mul(0.5).mul(screenSize.y.mul(0.5).mul(cameraProjectionMatrix.element(int(1)).y)).div(max(vP.z.negate(), 1.0));
      const lod = smoothstep(1.6, 4.5, cellPx);
      const sw = max(float(0.02), fwRim.mul(0.9)).toVar();
      const seam = smoothstep(float(1.0).sub(sw), float(1.0), rim);
      const pgS = gg.xy.add(vec2(1.3e-4, 0.7e-4));
      const cq = cos(atan(pgS.y, pgS.x).sub(Math.PI / 6).mul(3.0));
      const c2 = cq.mul(cq), c4 = c2.mul(c2), c8 = c4.mul(c4);
      const nodeK = c8.mul(c8).mul(smoothstep(float(1.0).sub(sw.mul(2.2)), 1.0, rim));
      const rad0 = smoothstep(0.55, 0.97, sB.x);
      const radial = rad0.mul(rad0);
      const flowK = sA.x;
      const f2 = flowK.mul(flowK);
      const latK = seam.mul(float(0.01).add(radial.mul(0.28)).mul(float(0.2).add(flowK.mul(1.5))).add(f2.mul(0.2)))
        .add(nodeK.mul(float(0.02).add(radial.mul(0.12)).add(f2.mul(0.1)))).mul(lod).mul(U.fieldB.x);
      const r2 = rim.mul(rim);
      const cellK = f2.mul(flowK).mul(0.08).mul(float(0.45).add(r2.mul(0.55))).add(sA.y.mul(0.45).mul(float(0.25).add(r2.mul(0.75))));
      const popK = sA.z.mul(sA.z.oneMinus()).mul(4.0);
      const Nv = normalize(vN.xyz).toVar();
      const V = normalize(vP.negate());
      const Lv = normalize(modelViewMatrix.mul(vec4(U.lightDir, 0.0)).xyz);
      const Hv = normalize(Lv.add(V));
      const dN = Nv.sub(normalize(vN0.xyz));
      const tiltK = saturate(length(dN).mul(9.0)).toVar();
      const rippleK = smoothstep(0.3, 1.0, tiltK).mul(float(0.25).add(r2.mul(0.75))).mul(0.12).mul(lod.mul(0.6).add(0.4));
      const fieldCol = mix(base, vec3(0.75, 0.9, 1.0), 0.2);
      const showE = fieldCol.mul(latK.add(cellK).add(rippleK)).mul(sA.z).mul(sA.w.oneMinus()).mul(step(0.0001, sB.z))
        .add(mix(fieldCol, vec3(0.85, 0.95, 1.0), 0.55).mul(popK.mul(seam.mul(0.55).add(0.05))));
      // połysk: płytka przechylona falą łapie światło — potęga 70 jak dawna `pow(max(n·h, 0), 70)`, przez exp / log
      // z podstawą ≥ 1e-4 (bez `pow` — ujemna podstawa w WGSL to NaN)
      const sp1 = max(dot(Nv, Hv), 1e-4);
      const spec = sCol.mul(exp(log(sp1).mul(70.0)).mul(tiltK).mul(0.8).mul(U.spec)).mul(body.add(edge));
      const attE = heatE.add(stressE).add(flashE).add(formE).add(spec).add(showE);
      // odłamki pęknięcia: szkło pola — jasny brzeg, stygnie do ciemnej czerwieni; pył — same linie rys
      const k = saturate(flyAge.div(max(lk.y, 0.05))).toVar();
      const fade = k.oneMinus().mul(k.oneMinus()).toVar();
      const hot = exp(flyAge.mul(-12.0)).toVar();
      const ember = mix(breakCol, vec3(0.5, 0.05, 0.03), smoothstep(0.15, 0.85, k));
      const nearS = vN0.w;
      const shardE = mix(ember, white, hot.mul(0.45)).mul(edge.mul(1.45)).add(ember.mul(0.05)).add(white.mul(hot).mul(0.12))
        .mul(fade).mul(mix(float(0.55), float(1.0), nearS));
      const dustE = breakCol.mul(edge.mul(crack).mul(1.5)).mul(fade);
      const breachE = mix(ramp, breakCol, 0.6).mul(edge.mul(2.1).add(0.3))
        .add(white.mul(exp(flyAge.mul(-6.0))).mul(edge.mul(0.6).add(0.4))).mul(fade).mul(heat.mul(0.5).add(0.6));
      const debrisE = mix(breachE, mix(shardE, dustE, step(1.5, lk.z)), step(0.5, lk.z));
      return vec4(clamp(mix(attE, debrisE, fly), vec3(0.0), vec3(40.0)), 0.0);
    })();
    const geoP = geometriaPlytki();
    widokWAtmosferze(mat, true, vP);
    const mesh = this.mesh = new THREE.Mesh(geoP, mat);
    mesh.name = 'tarcze dawne: płytki';
    mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.visible = false;

    // ── Załamanie tła (warstwa DIST): przechył płytki × maska świecenia, px bufora w osiach widoku ───────────────
    const dmat = this.distMaterial = new THREE.MeshBasicNodeMaterial();
    dmat.name = 'tarczeDawne/plytkiDist';
    dmat.transparent = true; dmat.depthWrite = false; dmat.depthTest = false;
    dmat.side = THREE.DoubleSide; dmat.forceSinglePass = true; dmat.lights = false; dmat.fog = false;
    dmat.premultipliedAlpha = false;
    dmat.blending = THREE.CustomBlending;
    dmat.blendEquation = THREE.AddEquation; dmat.blendSrc = THREE.OneFactor; dmat.blendDst = THREE.OneFactor;
    dmat.blendEquationAlpha = THREE.AddEquation; dmat.blendSrcAlpha = THREE.OneFactor; dmat.blendDstAlpha = THREE.OneFactor;
    dmat.vertexNode = tileVertex(true);
    dmat.fragmentNode = Fn(() => {
      const { lk, fF, slotF, I, st, mixB } = tileShade();
      const showD = prm(slotF, SLOT_D.HARD).z;
      const mask = saturate(I.mul(0.12).add(st.mul(mix(float(0.25), float(0.04), mixB))).add(lk.z.mul(0.4)).add(showD.mul(U.fieldC.w)))
        .mul(fF.y.oneMinus());
      const dN = normalize(vN.xyz).sub(normalize(vN0.xyz));
      const pxj = screenSize.y.mul(0.5).mul(cameraProjectionMatrix.element(int(1)).y).div(max(vP.z.negate(), 1.0));
      const o = dN.xy.mul(pxj.mul(U.refr).mul(-225.0)).mul(mask);
      return vec4(o, 0.0, 0.0);
    })();
    widokWAtmosferze(dmat, true, vP);
    const dmesh = this.distMesh = new THREE.Mesh(geoP, dmat);
    dmesh.name = 'tarcze dawne: płytki (DIST)';
    dmesh.frustumCulled = false; dmesh.visible = false;

    // ── Poświata pola na pancerzu: plama pod każdą płytką mnoży obraz (dst · (1 + src)) — z testem głębi wspólnej
    //    z kadłubami: plama płytki od strony kamery kładzie się na pancerz za nią, płytki za kadłubem są zasłonięte ──
    const vGl = varyingProperty('vec4', 'v_tdGlow');   // siła, E, kwadrat xy
    const vGs = varyingProperty('float', 'v_tdGlowSlot');
    const gmat = this.glowMaterial = new THREE.MeshBasicNodeMaterial();
    gmat.name = 'tarczeDawne/poswiata';
    // TYLKO PRZÓD (płytka zwrócona do kamery — kwadrat w bazie stycznej, t1 × t2 = n na zewnątrz): mnożenie się SKŁADA, a w 3D
    // za przednią warstwą płytek leży tylna strona pola — obie warstwy przeciążonego pola mnożyły tło × 10⁶ (bloom na cały
    // kadr); w dawnej grze była jedna warstwa (czasza z góry), tu też jedna — ta od strony patrzącego
    gmat.transparent = true; gmat.depthWrite = false; gmat.depthTest = true;
    gmat.side = THREE.FrontSide; gmat.lights = false; gmat.fog = false;
    gmat.premultipliedAlpha = false;
    gmat.blending = THREE.CustomBlending;
    gmat.blendEquation = THREE.AddEquation; gmat.blendSrc = THREE.DstColorFactor; gmat.blendDst = THREE.OneFactor;
    gmat.blendEquationAlpha = THREE.AddEquation; gmat.blendSrcAlpha = THREE.ZeroFactor; gmat.blendDstAlpha = THREE.OneFactor;
    gmat.vertexNode = Fn(() => {
      const inst = int(instanceIndex).toVar();
      const k = inst.div(CAP).toVar();
      const tile = inst.sub(k.mul(CAP)).toVar();
      const slot = int(ACT.element(k).x).toVar();
      const id = slot.mul(CAP).add(tile).toVar();
      const pos = prm(slot, SLOT_D.POS).toVar();
      const r0 = prm(slot, SLOT_D.R0).toVar(), r1 = prm(slot, SLOT_D.R1).toVar(), r2 = prm(slot, SLOT_D.R2).toVar();
      const geomV = prm(slot, SLOT_D.GEOM).toVar();
      const miscV = prm(slot, SLOT_D.MISC).toVar();
      const showV = prm(slot, SLOT_D.HARD).z.toVar();
      const b0 = baseOf(int(pos.w), tile).toVar();
      const restA = vec4(TILES.element(b0)).toVar();
      const n0 = vec3(TILES.element(b0.add(1)).xyz).toVar();
      const poseA = vec4(poseB.element(id)).toVar();
      const lookA = vec4(lookB.element(id)).toVar();
      const tiltA = vec4(tiltB.element(id)).toVar();
      const att = float(step(poseA.w, 1e-5)).toVar();
      const eN = max(tiltA.w, 0.0).toVar();
      const showK = float(0.0).toVar();
      If(showV.greaterThan(0.0).and(att.greaterThan(0.5)), () => {
        const f = fieldFlow(restA.xyz, n0, geomV.x).mul(U.fieldB.y);
        const seed = vec4(TILES.element(b0.add(1))).w;
        const hAppear = shieldHash12(vec2(seed.mul(149.0), 7.7));
        const appearV = smoothstep(hAppear.mul(0.72), hAppear.mul(0.72).add(0.28), showV);
        showK.assign(appearV.mul(U.fieldC.y).mul(float(0.01).add(f.mul(sqrt(f)).mul(0.11))));
      });
      const glowK = eN.mul(0.8).add(max(lookA.y.sub(0.3), 0.0).div(0.7).mul(0.35).mul(att))
        .add(abs(tiltA.z).mul(0.012).mul(att)).add(showK).mul(U.hullGlow).toVar();
      const jest = float(step(float(tile).add(0.5), miscV.y)).mul(step(0.5, geomV.w)).mul(step(0.004, glowK)).toVar();
      const [t1, t2] = bazaStyczna(normalize(n0));
      const q = positionGeometry.xy;
      // plama na RZUCIE na kadłub (dawniej pod płytkami czaszy, na pancerzu): 0,8 × odstęp pola w głąb — kadłub leży ~odstęp
      // pod polem (pole = otoczka kul o promieniu odstępu wokół kadłuba), plama zostaje tuż nad nim (test głębi ją przycina)
      const L = restA.xyz.sub(n0.mul(prm(slot, SLOT_D.EXT).w.mul(0.8))).add(t1.mul(q.x).add(t2.mul(q.y)).mul(geomV.x.mul(1.3)));
      const p = vec3(dot(r0.xyz, L), dot(r1.xyz, L), dot(r2.xyz, L)).add(pos.xyz);
      vGl.assign(vec4(glowK, eN, q));
      vGs.assign(float(slot));
      const klip = vec4(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(p, 1.0)))).toVar();
      return mix(vec4(2.0, 2.0, 2.0, 1.0), klip, jest);
    })();
    gmat.fragmentNode = Fn(() => {
      const gl = vec4(vGl).toVar();
      const look = prm(int(vGs.add(0.5)), SLOT_D.LOOK);
      const lColor = mix(vec3(1.0, 0.08, 0.04), look.xyz, look.w);
      const col = mix(mix(lColor, vec3(1.25, 1.3, 1.4), smoothstep(0.42, 0.9, gl.y)), vec3(1.9, 0.62, 0.16), smoothstep(0.95, 1.45, gl.y));
      const q = gl.zw;
      const g = exp(dot(q, q).mul(-2.8)).mul(float(1.0).sub(smoothstep(0.8, 1.0, length(q))));
      // dawna pula: plama × 1,6 / 2,6 · 2, „plamy sąsiadów sumują się (~× 2,6)” — zamierzona poświata to dst · (1 + S),
      // S = 3,2 · siła · barwa. Mieszanie MNOŻY kolejne plamy (dst · (1 + s₁)(1 + s₂)…), więc przy silnym polu (fala i stres
      // na całym polu przy pęknięciu) ~8 nakładających się plam dawało × 20 i bloom na cały kadr. Każda plama mnoży przez
      // swój udział w (1 + S): (1 + S)^(g / 2,6) — iloczyn sąsiadów = 1 + S, dla słabego pola to samo co dawniej.
      const S = col.mul(gl.x).mul(3.2);
      return vec4(exp(log(vec3(1.0).add(S)).mul(g.div(2.6))).sub(1.0), 0.0);
    })();
    widokWAtmosferze(gmat, true);
    const gmesh = this.glowMesh = new THREE.Mesh(geometriaKwadratu(), gmat);
    gmesh.name = 'tarcze dawne: poświata na pancerzu';
    gmesh.frustumCulled = false; gmesh.renderOrder = 9; gmesh.visible = false;

    // ── Czasza POKAZANEJ tarczy (tryb TARCZE gracza): powierzchnia pola z mapy sześcianu kształtu (instancja = slot),
    //    gładki świecący brzeg na SYLWETCE (w 3D brzeg pola to sylwetka; grubość w j. jak dawny brzeg, ≥ limbPx px),
    //    pas przy krawędzi, prądy energii, poświata wnętrza; w DIST — soczewka przy sylwetce ────────────────────────
    const vFp = varyingProperty('vec3', 'v_tdFieldPv');
    const vFn = varyingProperty('vec3', 'v_tdFieldNv');
    const vFr = varyingProperty('vec4', 'v_tdFieldR');   // rama M xyz, slot
    const vFnm = varyingProperty('vec3', 'v_tdFieldN');  // normalna ramy M
    const vFc = varyingProperty('vec3', 'v_tdFieldC');   // środek kształtu w przestrzeni widoku (kąt wokół osi widoku — „crawl”)
    const fieldVertex = Fn(() => {
      const k = int(instanceIndex).toVar();
      const slot = int(ACT.element(k).x).toVar();
      const pos = prm(slot, SLOT_D.POS).toVar();
      const r0 = prm(slot, SLOT_D.R0).toVar(), r1 = prm(slot, SLOT_D.R1).toVar(), r2 = prm(slot, SLOT_D.R2).toVar();
      const cen = prm(slot, SLOT_D.CEN).toVar(), ext = prm(slot, SLOT_D.EXT).toVar();
      const show = prm(slot, SLOT_D.HARD).z.toVar();
      const model = int(pos.w).toVar();
      const d = vec3(normalize(positionGeometry)).toVar();
      const pkt = (dd) => cen.xyz.add(ext.xyz.mul(dd).mul(promienRB(model, dd)));
      const P0 = vec3(pkt(d)).toVar();
      const [u1, u2] = bazaStyczna(d);
      const P1 = vec3(pkt(normalize(d.add(u1.mul(0.02))))).toVar();
      const P2 = vec3(pkt(normalize(d.add(u2.mul(0.02))))).toVar();
      const nn = vec3(normalize(cross(P1.sub(P0), P2.sub(P0)))).toVar();
      nn.assign(select(dot(nn, P0.sub(cen.xyz)).lessThan(0.0), nn.negate(), nn));
      const p = vec3(dot(r0.xyz, P0), dot(r1.xyz, P0), dot(r2.xyz, P0)).add(pos.xyz).toVar();
      const nw = vec3(dot(r0.xyz, nn), dot(r1.xyz, nn), dot(r2.xyz, nn));
      const pv = vec3(modelViewMatrix.mul(vec4(p, 1.0)).xyz).toVar();
      vFp.assign(pv);
      vFn.assign(normalize(modelViewMatrix.mul(vec4(nw, 0.0)).xyz));
      vFr.assign(vec4(P0, float(slot)));
      vFnm.assign(nn);
      const cw = vec3(dot(r0.xyz, cen.xyz), dot(r1.xyz, cen.xyz), dot(r2.xyz, cen.xyz)).add(pos.xyz);
      vFc.assign(modelViewMatrix.mul(vec4(cw, 1.0)).xyz);
      const klip = vec4(cameraProjectionMatrix.mul(vec4(pv, 1.0))).toVar();
      return mix(vec4(2.0, 2.0, 2.0, 1.0), klip, step(0.0005, show));
    })();
    const fieldShade = () => {
      const slotF = int(vFr.w.add(0.5)).toVar();
      const nv = normalize(vFn).toVar();
      const V = normalize(vFp.negate()).toVar();
      const nvd = abs(dot(nv, V)).toVar();
      // pochodna na początku (pułapki 15, 29): odległość od sylwetki w px = n·v / (2 · |∇(n·v)|) — dla każdego kształtu;
      // długość gradientu (nie `fwidth` = |dx| + |dy|, które na skośnych krawędziach zaniża odległość do √2 razy)
      const fwN = float(0.0).toVar();
      fwN.assign(length(vec2(dFdx(nvd), dFdy(nvd))));
      const R = max(prm(slotF, SLOT_D.MISC).z, 1.0).toVar();
      const pxj = screenSize.y.mul(0.5).mul(cameraProjectionMatrix.element(int(1)).y).div(max(vFp.z.negate(), 1.0)).toVar();
      return { slotF, nv, V, nvd, R, pxj, fwN };
    };
    const fmat = this.fieldMaterial = new THREE.MeshBasicNodeMaterial();
    fmat.name = 'tarczeDawne/czasza';
    fmat.transparent = true; fmat.depthWrite = false; fmat.depthTest = true;
    fmat.side = THREE.FrontSide; fmat.lights = false; fmat.fog = false;
    fmat.premultipliedAlpha = false;
    fmat.blending = THREE.CustomBlending;
    fmat.blendEquation = THREE.AddEquation; fmat.blendSrc = THREE.OneFactor; fmat.blendDst = THREE.OneFactor;
    fmat.blendEquationAlpha = THREE.AddEquation; fmat.blendSrcAlpha = THREE.ZeroFactor; fmat.blendDstAlpha = THREE.OneFactor;
    fmat.vertexNode = fieldVertex;
    fmat.fragmentNode = Fn(() => {
      const { slotF, nvd, R, pxj, fwN } = fieldShade();
      const look = prm(slotF, SLOT_D.LOOK).toVar();
      const cell = prm(slotF, SLOT_D.GEOM).x.toVar();
      const show = prm(slotF, SLOT_D.HARD).z.toVar();
      const lp = prm(slotF, SLOT_D.MISC).w.toVar();
      const FA = U.fieldA, FB = U.fieldB;
      const base = mix(vec3(1.0, 0.08, 0.04), look.xyz, look.w).toVar();
      // odległość od sylwetki [j.]: przy sylwetce n·v ≈ √(2d / ρ) (ρ — promień krzywizny), więc d = n·v / (2 |∇(n·v)|) w px,
      // ÷ px na j. — bez założenia kuli (dawny brzeg obrysu: gauss odległości, grubość ≥ limbPx px)
      const d = nvd.div(max(fwN, 1e-5).mul(2.0)).div(max(pxj, 1e-4)).toVar();
      const sig = min(max(FA.y, FA.z.div(max(pxj, 1e-4))), R.mul(0.025)).toVar();
      const q = d.div(sig);
      const limb = exp(q.mul(q).negate()).toVar();
      const tail = exp(d.div(sig.mul(7.0)).negate());
      // pas przy krawędzi (fresnel) i poświata wnętrza
      const tR = float(1.0).sub(nvd);
      const band = smoothstep(0.5, 1.0, tR);
      const band3 = band.mul(band).mul(band);
      const flow = fieldFlow(vFr.xyz, vFnm, cell).mul(FB.y).toVar();
      // drobne przebiegi wzdłuż brzegu (dawny „crawl”): szum po kącie wokół osi widoku przez środek pola, 6 okresów na obwód
      const kat = atan(vFp.y.sub(vFc.y), vFp.x.sub(vFc.x)).mul(6.0 / (2 * Math.PI));
      const crawl = texture(noiseTex, vec2(kat.sub(U.time.mul(U.fieldC.z).mul(0.045)), 0.61), float(0.0)).b;
      const limbK = limb.mul(1.55).mul(float(0.7).add(flow.mul(0.85)).add(crawl.mul(0.35))).add(tail.mul(0.3).mul(float(0.6).add(flow.mul(0.8))));
      const E = base.mul(limbK.mul(FA.x).add(band3.mul(band).mul(FA.w).mul(0.085).mul(float(0.25).add(flow.mul(1.6))))
        .add(FB.w.mul(0.012))).add(vec3(0.85, 0.95, 1.0).mul(limb.mul(limb).mul(0.42).mul(FA.x)));
      const on = smoothstep(0.0, 0.55, show);
      const pop = show.mul(show.oneMinus()).mul(4.0);
      const fl = texture(noiseTex, vec2(U.time.mul(0.83), 0.17), float(0.0)).a;
      const flick = mix(float(1.0), smoothstep(0.25, 0.75, fl).mul(0.85).add(0.15), lp);
      return vec4(clamp(E.mul(on.add(pop.mul(0.4))).mul(flick), vec3(0.0), vec3(40.0)), 0.0);
    })();
    const fieldGeo = geometriaCzaszy();
    widokWAtmosferze(fmat, true, vFp);
    const fmesh = this.fieldMesh = new THREE.Mesh(fieldGeo, fmat);
    fmesh.name = 'tarcze dawne: czasza pokazanej tarczy';
    fmesh.frustumCulled = false; fmesh.renderOrder = 9.5; fmesh.visible = false;

    const fdmat = this.fieldDistMaterial = new THREE.MeshBasicNodeMaterial();
    fdmat.name = 'tarczeDawne/czaszaDist';
    fdmat.transparent = true; fdmat.depthWrite = false; fdmat.depthTest = false;
    fdmat.side = THREE.FrontSide; fdmat.lights = false; fdmat.fog = false;
    fdmat.premultipliedAlpha = false;
    fdmat.blending = THREE.CustomBlending;
    fdmat.blendEquation = THREE.AddEquation; fdmat.blendSrc = THREE.OneFactor; fdmat.blendDst = THREE.OneFactor;
    fdmat.blendEquationAlpha = THREE.AddEquation; fdmat.blendSrcAlpha = THREE.OneFactor; fdmat.blendDstAlpha = THREE.OneFactor;
    fdmat.vertexNode = fieldVertex;
    fdmat.fragmentNode = Fn(() => {
      const { slotF, nv, nvd, R, pxj } = fieldShade();
      const show = prm(slotF, SLOT_D.HARD).z;
      // soczewka przy sylwetce: tło przesunięte ku środkowi pola (kierunek — normalna w ekranie), sufit 14 px
      const tR = float(1.0).sub(nvd);
      const lensP = smoothstep(0.55, 0.92, tR).mul(float(1.0).sub(smoothstep(0.92, 1.0, tR)));
      const dirS = normalize(nv.xy.add(vec2(1e-4, 0.0)));
      const flow = fieldFlow(vFr.xyz, vFnm, prm(slotF, SLOT_D.GEOM).x);
      const amp = min(R.mul(0.011).mul(pxj), 14.0).mul(U.fieldC.x).mul(U.refr);
      return vec4(dirS.mul(amp.mul(lensP).mul(smoothstep(0.0, 0.6, show)).mul(float(0.8).add(flow.mul(0.4)))), 0.0, 0.0);
    })();
    widokWAtmosferze(fdmat, true, vFp);
    const fdmesh = this.fieldDistMesh = new THREE.Mesh(fieldGeo, fdmat);
    fdmesh.name = 'tarcze dawne: czasza (DIST)';
    fdmesh.frustumCulled = false; fdmesh.visible = false;

    this._buildSparks(prm, promienRB);
  }

  // ── Iskry (compute): ślizg po powierzchni pola slotu (promień z mapy sześcianu), mniejszość odlatuje ────────────
  _buildSparks(prm, promienRB) {
    const N = DAWNA_ISKRY, U = this.U, SV = SLOT_D_VEC4;
    const pos = this.spPos = instancedArray(N, 'vec4');    // xyz (rama M slotu), wiek
    const vel = this.spVel = instancedArray(N, 'vec4');    // prędkość, życie (> 0 ślizg, < 0 lot)
    const info = this.spInfo = instancedArray(N, 'vec4');  // żar, grubość [j.], chwila narodzin, slot
    for (let i = 0; i < N; i++) pos.value.array[i * 4 + 3] = 1e9;
    const mk = () => Array.from({ length: DAWNA_ZGLOSZENIA_ISKIER }, () => new THREE.Vector4(0, 0, 0, 0));
    this.spA = mk(); this.spB = mk(); this.spC = mk(); this.spD = mk(); this.spE = mk();
    const SA = uniformArray(this.spA, 'vec4').setName('tarczeDawneSpA');
    const SB = uniformArray(this.spB, 'vec4').setName('tarczeDawneSpB');
    const SCc = uniformArray(this.spC, 'vec4').setName('tarczeDawneSpC');
    const SD = uniformArray(this.spD, 'vec4').setName('tarczeDawneSpD');
    const SE = uniformArray(this.spE, 'vec4').setName('tarczeDawneSpE');
    this._gpuOnly.push(vel, info);
    const TWO_PI = Math.PI * 2;
    this.kSparks = Fn(() => {
      // wątek → indeks pierścienia w łuku żywych iskier (`zakresIskier`: od najstarszego żywego zgłoszenia do kursora)
      const idx = int(instanceIndex).add(U.spOd).mod(int(N)).toVar();
      const fi = float(idx).toVar();
      const p = vec4(pos.element(idx)).toVar();
      const v = vec4(vel.element(idx)).toVar();
      const inf = vec4(info.element(idx)).toVar();
      Loop({ start: 0, end: U.spCount, type: 'int', condition: '<', name: 'sp' }, ({ sp }) => {
        const a = vec4(SA.element(sp)).toVar();
        const b = vec4(SB.element(sp)).toVar();
        const rel = fi.sub(b.w).add(N).mod(N);
        If(rel.lessThan(a.w), () => {
          const c = vec4(SCc.element(sp)).toVar();
          const d = vec4(SD.element(sp)).toVar();
          const e = vec4(SE.element(sp)).toVar();
          const s = fi.add(U.spSeed);
          const h1 = hash(s.mul(3.0).add(1.0)), h2 = hash(s.mul(5.0).add(2.0)), h3 = hash(s.mul(7.0).add(3.0));
          const h4 = hash(s.mul(11.0).add(4.0)), h5 = hash(s.mul(13.0).add(5.0)), h6 = hash(s.mul(17.0).add(6.0));
          const speed = mix(c.x, c.y, h3.mul(h3));
          const life = mix(c.z, c.w, h4);
          const fly = h1.lessThan(d.x);
          const rd = vec3(h2.mul(2.0).sub(1.0), h5.mul(2.0).sub(1.0), h6.mul(2.0).sub(1.0));
          const nrm = normalize(b.xyz.add(vec3(1e-4, 0.0, 0.0))).toVar();
          const dirF = normalize(nrm.add(rd.mul(d.w)).add(nrm.mul(0.25)));
          // ślizg: kierunek styczny z wachlarza wokół punktu trafienia
          const [u1, u2] = bazaStyczna(nrm);
          const ang = h2.mul(TWO_PI);
          const dirS = u1.mul(cos(ang)).add(u2.mul(sin(ang)));
          p.assign(vec4(a.xyz, 0.0));
          v.assign(vec4(select(fly, dirF.mul(speed.mul(1.25)), dirS.mul(speed.mul(0.35))), select(fly, life.mul(0.7).negate(), life)));
          inf.assign(vec4(d.y, d.z.mul(h5.mul(0.6).add(0.7)), U.time, e.x));
        });
      });
      const slot = int(inf.w).toVar();
      const lifeAbs = abs(v.w).toVar();
      If(p.w.lessThan(lifeAbs), () => {
        If(v.w.greaterThan(0.0), () => {
          // ślizg po polu slotu: krok, dosunięcie do pola WZDŁUŻ jego normalnej (R' z mapy kształtu), prędkość styczna
          const cen = prm(slot, SLOT_D.CEN).toVar(), ext = prm(slot, SLOT_D.EXT).toVar();
          const model = int(prm(slot, SLOT_D.POS).w).toVar();
          // AGENT: wzór jak w lustrze CPU `krokIskryPola` (`ksztalt.js`, tam opis) — zmieniaj oba naraz.
          const a = p.xyz.add(v.xyz.mul(U.dt)).toVar();
          const q = a.sub(cen.xyz).div(ext.xyz).toVar();
          const l = max(length(q), 1e-4).toVar();
          const h = ISKRA_POLA.probka;
          const dR = (o) => promienRB(model, q.add(o)).sub(promienRB(model, q.sub(o)));
          const gR = vec3(0.0).toVar();
          gR.assign(vec3(dR(vec3(h, 0.0, 0.0)), dR(vec3(0.0, h, 0.0)), dR(vec3(0.0, 0.0, h))).div(2.0 * h));
          const g = q.div(l).sub(gR).div(ext.xyz).toVar();
          const gl = max(length(g), 1e-6).toVar();
          const nn = g.div(gl).toVar();
          const xyz = a.sub(nn.mul(l.sub(promienRB(model, q)).div(gl).sub(ISKRA_POLA.nadPolem)));
          const vt = v.xyz.sub(nn.mul(dot(v.xyz, nn))).toVar();
          const vn = length(v.xyz).mul(exp(U.dt.mul(-ISKRA_POLA.opor))).div(max(length(vt), 1e-3));
          v.assign(vec4(vt.mul(vn), v.w));
          p.assign(vec4(xyz, p.w.add(U.dt)));
        }).Else(() => {
          const nv = v.xyz.mul(exp(U.dt.mul(-2.4)));
          p.assign(vec4(p.xyz.add(nv.mul(U.dt)), p.w.add(U.dt)));
          v.assign(vec4(nv, v.w));
        });
      });
      pos.element(idx).assign(p);
      vel.element(idx).assign(v);
      info.element(idx).assign(inf);
    })().compute(N);
    this._kernels.push(this.kSparks);

    // Rysunek: smuga wzdłuż prędkości (dawna: długość max(v · 0,024; 5) j., grubość w j. ≥ 1,3 px), w ekranie.
    const vI = varyingProperty('vec4', 'v_tdIskra');      // u wzdłuż, v w poprzek, —, —
    const vIC = varyingProperty('vec3', 'v_tdIskraBarwa');
    const ms = this.sparkMaterial = new THREE.MeshBasicNodeMaterial();
    ms.name = 'tarczeDawne/iskry';
    ms.lights = false; ms.fog = false; ms.transparent = true; ms.depthWrite = false; ms.depthTest = true;
    ms.side = THREE.DoubleSide; ms.forceSinglePass = true;
    ms.premultipliedAlpha = false;
    ms.blending = THREE.CustomBlending;
    ms.blendEquation = THREE.AddEquation; ms.blendSrc = THREE.OneFactor; ms.blendDst = THREE.OneFactor;
    ms.blendEquationAlpha = THREE.AddEquation; ms.blendSrcAlpha = THREE.ZeroFactor; ms.blendDstAlpha = THREE.OneFactor;
    ms.vertexNode = Fn(() => {
      const idx = int(instanceIndex).add(U.spOd).mod(int(N)).toVar();
      const a = vec4(pos.element(idx)).toVar(), b = vec4(vel.element(idx)).toVar(), c = vec4(info.element(idx)).toVar();
      const slot = int(c.w).toVar();
      const sb = slot.mul(SV).toVar();
      const posS = prm(slot, SLOT_D.POS).toVar();
      const r0 = prm(slot, SLOT_D.R0).toVar(), r1 = prm(slot, SLOT_D.R1).toVar(), r2 = prm(slot, SLOT_D.R2).toVar();
      const geom = prm(slot, SLOT_D.GEOM).toVar(), misc = prm(slot, SLOT_D.MISC).toVar(), look = prm(slot, SLOT_D.LOOK).toVar();
      const lifeT = abs(b.w).toVar();
      const life = saturate(a.w.div(max(lifeT, 0.001))).toVar();
      const zyje = float(step(a.w, lifeT).mul(step(0.5, geom.w)).mul(step(misc.x, c.z)).mul(step(0.0001, lifeT))).toVar();
      const speed = length(b.xyz).toVar();
      const kier = b.xyz.div(max(speed, 1e-3));
      const lenW = max(speed.mul(0.024), 5.0);
      const rot = (L) => vec3(dot(r0.xyz, L), dot(r1.xyz, L), dot(r2.xyz, L)).add(posS.xyz);
      const glowa = rot(a.xyz.add(kier.mul(lenW.mul(0.5))));
      const ogon = rot(a.xyz.sub(kier.mul(lenW.mul(0.5))));
      const cg = vec4(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(glowa, 1.0)))).toVar();
      const co = vec4(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(ogon, 1.0)))).toVar();
      zyje.mulAssign(step(1e-6, cg.w).mul(step(1e-6, co.w)));
      const pol = vec2(screenSize.mul(0.5)).toVar();
      const wg = max(abs(cg.w), 1e-6).toVar(), wo = max(abs(co.w), 1e-6).toVar();
      const pg = vec2(cg.xy.div(wg).mul(pol)).toVar(), po = vec2(co.xy.div(wo).mul(pol)).toVar();
      const d = vec2(pg.sub(po)).toVar();
      const L = float(length(d)).toVar();
      const kk = vec2(mix(vec2(1.0, 0.0), d.div(max(L, 0.01)), step(0.01, L))).toVar();
      const prost = vec2(kk.y.negate(), kk.x).toVar();
      // grubość: dawna w j. świata × px na j. przy iskrze, nie cieńsza niż `sparkMinPx`
      const pxj = pol.y.mul(cameraProjectionMatrix.element(int(1)).y).div(wg);
      const w = max(c.y.mul(mix(float(1.0), float(0.45), life)).mul(pxj), U.sparkMinPx).mul(0.5).toVar();
      const wzd = float(positionGeometry.x).toVar(), wpo = float(positionGeometry.y).toVar();
      const pp = vec2(mix(po.sub(kk.mul(w)), pg.add(kk.mul(w)), wzd).add(prost.mul(w.mul(wpo)))).toVar();
      const zc = float(mix(co.z.div(wo), cg.z.div(wg), wzd)).toVar();
      const fade = life.oneMinus();
      vI.assign(vec4(wzd.mul(2.0).sub(1.0), wpo, fade.mul(fade).mul(c.x).mul(zyje), 0.0));
      const lColor = mix(vec3(1.0, 0.08, 0.04), look.xyz, look.w);
      vIC.assign(mix(vec3(3.9, 4.1, 4.4), lColor.mul(2.3), smoothstep(0.0, 0.55, life)));
      return mix(vec4(2.0, 2.0, 2.0, 1.0), vec4(pp.div(max(pol, vec2(1.0))), zc, 1.0), zyje);
    })();
    ms.fragmentNode = Fn(() => {
      const i = vec4(vI).toVar();
      const core = exp(i.y.mul(i.y).mul(-26.0));
      const col = mix(vIC, vec3(4.4), core.mul(0.5)).mul(i.z);
      const maskS = exp(i.x.mul(i.x).mul(-2.2).add(i.y.mul(i.y).mul(-7.0)));
      return vec4(clamp(col.mul(maskS).mul(U.sparkGain), vec3(0.0), vec3(40.0)), 0.0);
    })();
    const gi = new THREE.InstancedBufferGeometry();
    gi.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    gi.setIndex([0, 1, 2, 0, 2, 3]);
    gi.instanceCount = 0;       // długość łuku żywych iskier (`zakresIskier`)
    gi.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    widokWAtmosferze(ms, true);
    const smesh = this.sparkMesh = new THREE.Mesh(gi, ms);
    smesh.name = 'tarcze dawne: iskry';
    smesh.frustumCulled = false; smesh.renderOrder = 13; smesh.visible = false;
    this._spCursor = 0;
    this._spCount = 0;
    this.iskryUzyte = 0;
    // zgłoszenia w locie (pierścień): początek w puli, koniec życia [czas obrazu] — łuk żywych iskier
    // `cum` — łączna liczba iskier wyemitowanych przed zgłoszeniem (po zawinięciu pierścienia indeks `od` nie mówi, ile
    // iskier od niego minęło); przepełnienie rejestru łączy dwa najstarsze zgłoszenia (łuk nie gubi żywych iskier)
    this._zgl = { od: new Int32Array(512), cum: new Float64Array(512), koniec: new Float64Array(512), glowa: 0, ogon: 0 };
    this._wyemitowane = 0;
  }

  /** Model (wpis `ShieldPool3D.zarejestrujModel` + kształt K): sąsiedzi płytek i mapa sześcianu kształtu → GPU (raz). */
  zarejestrujModel(K, w) {
    if (!w || this._modele?.has(w.indeks)) return;
    (this._modele || (this._modele = new Set())).add(w.indeks);
    const D = this.tilesB.value.array, o = w.indeks * CAP * PLYTKA_FLOAT;
    const nb = sasiedziPlytek(D.subarray(o, o + CAP * PLYTKA_FLOAT), w.n, w.h, CAP);
    this.nbrB.value.array.set(nb, w.indeks * CAP * 6);
    this.nbrB.value.needsUpdate = true;
    if (K.M !== DAWNA_M) throw new Error(`tarcze dawne: mapa kształtu ${K.M} ≠ ${DAWNA_M}`);
    this.rbB.value.array.set(K.r, w.indeks * TAB);
    this.rbB.value.needsUpdate = true;
    let s = 0, m = 0;
    for (let i = 0; i < w.n * 6; i++) if (nb[i] >= 0) s++;
    for (let i = 0; i < w.n; i++) { let c = 0; for (let k = 0; k < 6; k++) if (nb[i * 6 + k] >= 0) c++; if (c < 3) m++; }
    return { sredniaSasiadow: s / Math.max(1, w.n), maloSasiadow: m };
  }

  slotVec(s, i) { return this.slotData[s * SLOT_D_VEC4 + i]; }

  /** Zdarzenie klatki: punkt ramy M, promień [j.], impuls fali [j./s] (ujemny — w głąb), energia, slot, sama fala (0/1). */
  zdarzenie(slot, x, y, z, promien, impuls, energia, samaFala = 0) {
    if (this._evN >= DAWNA_ZDARZENIA) return false;
    const i = this._evN++;
    this.evA[i].set(x, y, z, impuls);
    this.evB[i].set(energia, slot, samaFala, promien);
    return true;
  }
  get zdarzenWolnych() { return DAWNA_ZDARZENIA - this._evN; }
  /** Zdarzenia klatki → uniform (przed dispatchem); zwraca liczbę i zeruje kolejkę. */
  zatwierdzZdarzenia() { const n = this._evN; this.U.evCount.value = n; this._evN = 0; return n; }

  /** Zgłoszenie iskier (rama M slotu): punkt, normalna, liczba, prędkość min / maks, życie min / maks, lot, żar, grubość, rozrzut. */
  iskry(slot, x, y, z, nx, ny, nz, count, vmin, vmax, lmin, lmax, flyFrac, heat, width, spread, koniec = Infinity) {
    if (this._spCount >= DAWNA_ZGLOSZENIA_ISKIER) return 0;
    const n = Math.min(Math.floor(count), DAWNA_ISKRY >> 3);
    if (n <= 0) return 0;
    const i = this._spCount++;
    this.spA[i].set(x, y, z, n);
    this.spB[i].set(nx, ny, nz, this._spCursor);
    this.spC[i].set(vmin, vmax, lmin, lmax);
    this.spD[i].set(flyFrac, heat, width, spread);
    this.spE[i].set(slot, 0, 0, 0);
    const Z = this._zgl;
    if (((Z.glowa + 1) & 511) === Z.ogon) {
      // rejestr pełny: dwa najstarsze w jedno (początek starszego, koniec życia późniejszy)
      const a = Z.ogon, b = (a + 1) & 511;
      Z.od[b] = Z.od[a]; Z.cum[b] = Z.cum[a]; if (Z.koniec[a] > Z.koniec[b]) Z.koniec[b] = Z.koniec[a];
      Z.ogon = b;
    }
    const q = Z.glowa;
    Z.od[q] = this._spCursor; Z.cum[q] = this._wyemitowane; Z.koniec[q] = koniec;
    Z.glowa = (q + 1) & 511;
    this._wyemitowane += n;
    this._spCursor = (this._spCursor + n) % DAWNA_ISKRY;
    return n;
  }
  /**
   * Łuk żywych iskier na chwilę `czas`: od najstarszego zgłoszenia, które jeszcze żyje, do kursora → `U.spOd`, liczba
   * instancji rysunku i wątków kernela (pełny obieg pierścienia — cała pula). Zwraca długość łuku.
   */
  zakresIskier(czas) {
    const Z = this._zgl, N = DAWNA_ISKRY;
    while (Z.ogon !== Z.glowa && Z.koniec[Z.ogon] < czas) Z.ogon = (Z.ogon + 1) & 511;
    let len = 0;
    if (Z.ogon !== Z.glowa) {
      const odZgl = this._wyemitowane - Z.cum[Z.ogon];
      // od najstarszego żywego zgłoszenia wyemitowano ≥ N iskier — pierścień obiegł całość: łuk = cała pula od kursora
      if (odZgl >= N) { len = N; this.U.spOd.value = this._spCursor; }
      else { len = odZgl; this.U.spOd.value = Z.od[Z.ogon]; }
    }
    this.iskryUzyte = len;
    this.sparkMesh.geometry.instanceCount = len;
    this.kSparks.count = Math.max(1, len);
    return len;
  }
  zatwierdzIskry(seed) {
    this.U.spCount.value = this._spCount; this.U.spSeed.value = seed;
    const any = this._spCount > 0; this._spCount = 0; return any;
  }

  /** Lista aktywnych slotów (kolejność instancji płytek, poświaty i czaszy). */
  ustawAktywne(lista, n, pokazane) {
    for (let k = 0; k < n; k++) this.aktData[k].x = lista[k];
    const ni = n * CAP;
    this.mesh.geometry.instanceCount = ni;
    this.glowMesh.geometry.instanceCount = ni;
    this.fieldMesh.geometry.instanceCount = n;      // geometria wspólna z warstwą DIST
    this.mesh.visible = n > 0;
    this.distMesh.visible = n > 0;
    this.glowMesh.visible = n > 0;
    this.fieldMesh.visible = n > 0 && pokazane;
    this.fieldDistMesh.visible = n > 0 && pokazane;
  }

  group(substeps) { return this._groups[Math.max(0, Math.min(DAWNA_MAKS_PODKROKOW, substeps & ~1))]; }
  get kernels() { return this._kernels; }
  get gpuOnlyBuffers() { return this._gpuOnly; }
  /** Siatki warstwy tarcz i warstwy DIST (rozgrzewka). */
  siatkiTarcz() { return [this.glowMesh, this.fieldMesh, this.mesh, this.sparkMesh]; }
  siatkiDist() { return [this.distMesh, this.fieldDistMesh]; }
}

function geometriaPlytki() {
  // 7 wierzchołków z indeksem: środek (−1, rim 0) i narożniki k (k, rim 1) — jak pula uproszczona
  const p = [-1, 0, 0], ix = [];
  for (let k = 0; k < 6; k++) { p.push(k, 1, 0); ix.push(0, 1 + k, 1 + (k + 1) % 6); }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  geo.setIndex(ix);
  geo.instanceCount = 0;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return geo;
}

function geometriaKwadratu() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

/** Sfera z sześcianu (kierunki ścieśnione; promień i położenie liczy shader z mapy kształtu slotu). */
function geometriaCzaszy(G = 28) {
  const pos = [], idx = [];
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3, o = pos.length / 3;
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
      const v = [0, 0, 0];
      v[a] = s; v[b] = -1 + 2 * i / G; v[c] = -1 + 2 * j / G;
      const l = Math.hypot(v[0], v[1], v[2]);
      pos.push(v[0] / l, v[1] / l, v[2] / l);
    }
    const W = G + 1;
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const p0 = o + j * W + i, p1 = p0 + 1, p2 = p0 + W, p3 = p2 + 1;
      // zwrot ścian na zewnątrz (FrontSide): dla s < 0 odwrócona kolejność
      if (s > 0) idx.push(p0, p1, p3, p0, p3, p2); else idx.push(p0, p3, p1, p0, p2, p3);
    }
  }
  // instancjonowana (instancja = aktywny slot) — `Mesh.count > 1` dopisywałby uuid siatki do klucza materiału (budowa w klatce)
  const g = new THREE.InstancedBufferGeometry();
  g.instanceCount = 0;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}
