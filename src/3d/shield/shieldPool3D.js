// src/3d/shield/shieldPool3D.js
//
// NOWA GRA — OBRAZ TARCZ 3D: pole dookoła CAŁEGO okrętu (góra, dół, burty, dziób, rufa), wygląd dawnych tarcz
// (`shieldPool.js` + `shield3D.js`: płytki-heksy, żar, szwy naprężenia, fala, błysk rdzenia, iskry ślizgające się po polu,
// pęknięcie powściągliwe — rysy, pył, mało odłamków; słabe pole czerwienieje i drga; rozruch i gaszenie widoczne).
// Tarcza jest NIEWIDOCZNA w spoczynku: płytka bez energii zwija się w wierzchołku (zero fragmentów).
//
// Dawna pula zostaje bez zmian (demo `dema/tarcza-webgpu.html`, stara ścieżka) — ta jest OBOK, na tych samych zasadach:
//  • PULA SLOTÓW: `SLOTY` slotów; slot dostaje tarcza „obudzona” (trafienie w ostatnich `budzenie` s, rozruch, gaszenie,
//    pęknięcie) — reszta nie kosztuje nic; JEDEN rysunek płytek (instancje = aktywne sloty × `POJEMNOSC`) i JEDEN rysunek
//    iskier (pierścień), warstwa tarcz (7), pass tarcz Core3D (wspólna głębia — płytki za kadłubem zasłonięte);
//  • GEOMETRIA PŁYTEK raz na model (`plytkiTarczy3D.js` z kształtu rdzenia — `ksztalt.js`, ta sama tablica co test
//    trafień) w JEDNYM buforze storage (model × pojemność × rekord płytki); per slot tylko blok uniformów (poza ramy M
//    okrętu względem początku siatki, barwa i HP, stan pola, pęknięcie) i 16 ostatnich trafień;
//  • STAN PŁYTKI ANALITYCZNIE w wierzchołku (bez kerneli compute): żar (energia trafień × gauss promienia klasy, stygnie),
//    błysk rdzenia, fala (pierścień od punktu trafienia, szwy naprężenia, ugięcie wzdłuż normalnej), wgniecenie
//    (sprężyste), rozruch / gaszenie (płytki zapalają się w losowej kolejności), słabe pole (czerwień, drżenie,
//    gaśnięcie komórek), pęknięcie (czoło od ostatniego trafienia: rysy na szwach, pył gaśnie w ułamku sekundy, ~8%
//    odłamków leci wzdłuż normalnej i stygnie do ciemnej czerwieni), dziury przebicia (bity binów z rdzenia);
//  • DUŻE LICZBY: siatki w grupie okrętów (początek fizyki), `position` siatki = rama gracza; poza slotu = rama okrętu
//    − początek siatki (małe liczby przy graczu).
// Barwy i progi z dawnej puli (`#5992f7`, rampa żaru, biel błysku, barwa pęknięcia 1 / 0,35 / 0,22). Czysty od Core3D —
// klej gry w `src/gra/tarcze/obraz.js`; WGSL budowany w Node (`tests/tarczeObraz.test.mjs`).
import * as THREE from 'three/webgpu';
import { widokWAtmosferze } from '../okretySzkielet/atmosfera.js';
import {
  Fn, If, Loop, abs, cameraProjectionMatrix, clamp, cos, dot, exp, float, floor, fract, instancedArray, instancedBufferAttribute,
  instanceIndex, int, length, max, min, mix, modelViewMatrix, normalize, positionGeometry, screenSize, sin, smoothstep, sqrt, step,
  uniform, uniformArray, uint, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { PLYTKA_VEC4, PLYTKA_FLOAT, plytkiTarczy } from './plytkiTarczy3D.js';

export const SLOTY_3D = 12;
export const POJEMNOSC_3D = 6144;
/** Różne kształty pól ładowane na starcie (także okręty z panelu flot bez kukły; 13 modeli z tarczą w rejestrze, ~0,8 MB na kształt). */
export const MODELE_3D = 14;
export const TRAFIEN_SLOTU = 16;
export const ISKRY_3D = 8192;
export const ISKRA_3D_FLOAT = 16;
/** Słowa bitów przebicia na slot (biny kształtu: 6 × 24² = 3456 → 108). */
export const SLOWA_DZIUR = 108;

/** Blok slotu: `SLOT_3D_VEC4` × vec4. */
export const SLOT_3D_VEC4 = 8;
export const SLOT_3D = Object.freeze({
  POS: 0,    // przesunięcie ramy okrętu od początku siatki xyz, indeks modelu
  R0: 1, R1: 2, R2: 3,   // wiersze macierzy obrotu ramy M (xyz)
  LOOK: 4,   // barwa pola rgb (liniowa), HP / max
  STAN: 5,   // postęp rozruchu, tryb (0 — spokój, 1 — rozruch, 2 — gaszenie), słabość pola 0…1, epoka slotu
  SHAT: 6,   // pęknięcie: punkt ramy M xyz, chwila startu (< 0 — brak)
  MISC: 7    // odstęp płytek, —, liczba płytek modelu, —
});

/** Strojenie wyglądu (wartości przepisywane do uniformów co klatkę — konsola: `window.__gra.tarcze.strojenie`). */
export const TARCZE_3D_STROJENIE = {
  heatPeak: 2.4, stressGain: 1.2, flashGain: 0.75,   // szczyt żaru i błysk niżej niż w dawnej puli (3,2 / 1): w perspektywie z bliska rdzeń trafienia prześwietlał okręt
  chlodzenie: 1.3,       // s — stygnięcie żaru płytek (0,5 × coolTime dawnej puli)
  fala: 900,             // j./s — prędkość fali po polu
  falaTlum: 1.6,         // 1/s — tłumienie fali
  wgniecenie: 7,         // j. — głębokość wgniecenia przy energii 1
  zasieg: 1.4,           // × promień klasy — szerokość krateru i żaru (reach)
  pekanie: { predkosc: 1300, kick: 260, kickR: 240, dryf: 60, czesc: 0.08, zycieOdl: [0.5, 1.1], zyciePylu: [0.09, 0.2], wyprzedzenie: 0.05 },
  iskry: 1,
  smuga: 0.035, szerokosc: 0.9, jasnosc: 0.55
};

export const BARWA_TARCZY = new THREE.Color('#5992f7');

function geometriaPlytki() {
  // 7 wierzchołków z indeksem: środek (−1, rim 0) i narożniki k (k, rim 1); 6 trójkątów wachlarza (stan płytki liczy się
  // w każdym wierzchołku — 7 zamiast 18 dawnych wierzchołków bez indeksu)
  const p = [-1, 0, 0], ix = [];
  for (let k = 0; k < 6; k++) { p.push(k, 1, 0); ix.push(0, 1 + k, 1 + (k + 1) % 6); }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  geo.setIndex(ix);
  geo.instanceCount = 0;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return geo;
}

export class ShieldPool3D {
  constructor() {
    const CAP = POJEMNOSC_3D, SV = SLOT_3D_VEC4, T = TARCZE_3D_STROJENIE;
    this.U = {
      czas: uniform(0), heatPeak: uniform(T.heatPeak), stressGain: uniform(T.stressGain), flashGain: uniform(T.flashGain),
      chlodzenie: uniform(T.chlodzenie), fala: uniform(T.fala), falaTlum: uniform(T.falaTlum), wgniecenie: uniform(T.wgniecenie),
      zasieg: uniform(T.zasieg),
      shatA: uniform(new THREE.Vector4(0, 0, 0, 0)),   // prędkość czoła, odrzut, zasięg odrzutu, dryf
      shatB: uniform(new THREE.Vector4(0, 0, 0, 0)),   // część odłamków, życie odłamka min / maks, wyprzedzenie rys
      shatC: uniform(new THREE.Vector4(0, 0, 0, 0)),   // życie pyłu min / maks, —, —
      smuga: uniform(T.smuga), szer: uniform(T.szerokosc), jasnosc: uniform(T.jasnosc)
    };
    this.slotData = Array.from({ length: SLOTY_3D * SV }, () => new THREE.Vector4(0, 0, 0, 0));
    this.trafData = Array.from({ length: SLOTY_3D * TRAFIEN_SLOTU * 2 }, () => new THREE.Vector4(0, 0, 0, 0));
    this.aktData = Array.from({ length: SLOTY_3D }, () => new THREE.Vector4(0, 0, 0, 0));
    const P = uniformArray(this.slotData, 'vec4').setName('tarcze3dSloty');
    const H = uniformArray(this.trafData, 'vec4').setName('tarcze3dTrafienia');
    const ACT = uniformArray(this.aktData, 'vec4').setName('tarcze3dAktywne');
    this._P = P;
    // geometria płytek wszystkich modeli (CPU pisze przy rejestracji modelu)
    const TILES = this.tilesB = instancedArray(MODELE_3D * CAP * PLYTKA_VEC4, 'vec4');
    const DZ = this.dziuryB = instancedArray(SLOTY_3D * SLOWA_DZIUR, 'uint');
    this.modele = new Map();     // klucz kształtu → { indeks, n, h }
    this.nModeli = 0;

    const U = this.U;
    const vA = varyingProperty('vec4', 'v_tarcza3dA');   // żar, naprężenie, błysk, zapalanie
    const vB = varyingProperty('vec4', 'v_tarcza3dB');   // rodzaj odłamka (0 płytka, 1 odłamek, 2 pył), postęp życia, rozgrzanie, HP
    const vR = varyingProperty('float', 'v_tarcza3dRim');
    const vC = varyingProperty('vec4', 'v_tarcza3dC');   // barwa pola rgb, rysa (0/1)

    const m = this.material = new THREE.MeshBasicNodeMaterial();
    m.name = 'tarcze3d/plytki';
    m.lights = false; m.fog = false; m.transparent = true; m.depthWrite = false; m.depthTest = true;
    m.side = THREE.DoubleSide; m.forceSinglePass = true;
    blendAddytywnePremul(m);
    m.vertexNode = Fn(() => {
      const inst = int(instanceIndex).toVar();
      const k = inst.div(CAP).toVar();
      const tile = inst.sub(k.mul(CAP)).toVar();
      const slot = int(ACT.element(k).x).toVar();
      const sb = slot.mul(SV).toVar();
      const pos = vec4(P.element(sb.add(SLOT_3D.POS))).toVar();
      const r0 = vec4(P.element(sb.add(SLOT_3D.R0))).toVar(), r1 = vec4(P.element(sb.add(SLOT_3D.R1))).toVar(), r2 = vec4(P.element(sb.add(SLOT_3D.R2))).toVar();
      const look = vec4(P.element(sb.add(SLOT_3D.LOOK))).toVar();
      const stn = vec4(P.element(sb.add(SLOT_3D.STAN))).toVar();
      const sh = vec4(P.element(sb.add(SLOT_3D.SHAT))).toVar();
      const misc = vec4(P.element(sb.add(SLOT_3D.MISC))).toVar();
      const jest = float(step(float(tile).add(0.5), misc.z)).toVar();
      const base = int(pos.w).mul(CAP).add(tile).mul(PLYTKA_VEC4).toVar();
      const A = vec4(TILES.element(base)).toVar();
      const Nn = vec4(TILES.element(base.add(1))).toVar();
      const ci = int(max(positionGeometry.x, 0.0)).toVar();
      const C = vec4(TILES.element(base.add(2).add(ci))).toVar();
      const naroznik = float(step(0.0, positionGeometry.x)).toVar();
      const ziarno = float(Nn.w).toVar();
      const cell = float(misc.x).toVar();
      const czas = float(U.czas).toVar();

      // ── trafienia slotu: żar, błysk, fala (naprężenie + ugięcie), wgniecenie ─────────────────────
      const heat = float(0).toVar(), flash = float(0).toVar(), stress = float(0).toVar(), dent = float(0).toVar(), wave = float(0).toVar();
      const hb = slot.mul(TRAFIEN_SLOTU * 2).toVar();
      Loop({ start: 0, end: TRAFIEN_SLOTU, type: 'int', condition: '<', name: 'th' }, ({ th }) => {
        const h1 = vec4(H.element(hb.add(th.mul(2)))).toVar();
        const h2 = vec4(H.element(hb.add(th.mul(2)).add(1))).toVar();
        const wiek = float(czas.sub(h1.w)).toVar();
        If(h2.y.greaterThan(0.0).and(wiek.greaterThanEqual(0.0)).and(wiek.lessThan(4.5)), () => {
          const dd = vec3(A.xyz.sub(h1.xyz)).toVar();
          const d2 = float(dot(dd, dd)).toVar();
          const r = float(h2.x.mul(U.zasieg)).toVar();
          const E = float(h2.y).toVar();
          // żar w promieniu zdarzenia (dawna pula: żar w promieniu, krater szerszy — `zasieg`)
          const rh = float(h2.x).toVar();
          const g2 = float(exp(d2.div(rh.mul(rh)).negate())).toVar();
          heat.addAssign(E.mul(g2).mul(exp(wiek.div(U.chlodzenie).negate())));
          flash.addAssign(E.mul(exp(d2.div(rh.mul(rh).mul(0.16)).negate())).mul(exp(wiek.mul(-14.0))));
          const d = float(sqrt(d2)).toVar();
          const fr = float(U.fala.mul(wiek)).toVar();
          const pas = float(max(r.mul(0.5), cell.mul(1.4))).toVar();
          const x = float(d.sub(fr).div(pas)).toVar();
          // fala gaśnie z odległością (≈ 3 promienie krateru) i w czasie — widać ją przy trafieniu, nie na całym polu
          const Ew = float(min(E, 1.0)).toVar();
          const fal = float(Ew.mul(exp(x.mul(x).negate())).mul(exp(wiek.mul(U.falaTlum).negate())).mul(exp(d.div(r.mul(3.0)).negate()))).toVar();
          stress.addAssign(fal.mul(0.8).add(Ew.mul(g2).mul(exp(wiek.mul(-4.5))).mul(0.6)));
          wave.addAssign(fal.mul(cos(x.mul(2.2))));
          dent.addAssign(Ew.mul(exp(d2.div(r.mul(r)).negate())).mul(exp(wiek.mul(-5.0))).mul(cos(wiek.mul(14.0))));
        });
      });

      // ── rozruch / gaszenie: płytki zapalają się / gasną w losowej kolejności (błysk przy przejściu) ──
      const tryb = float(stn.y).toVar();
      const postep = float(stn.x).toVar();
      const g = float(clamp(postep.sub(ziarno).div(0.1), 0.0, 1.0)).toVar();
      const zapal = float(g.mul(g.oneMinus()).mul(4.0).mul(step(0.5, tryb))).toVar();
      // obecność płytki w polu: w rozruchu / gaszeniu tylko „zapalone”
      const obecna = float(mix(float(1.0), step(ziarno, postep), step(0.5, tryb))).toVar();
      // ── słabe pole: drżenie, gaśnięcie komórek, czerwone migotanie ────────────────────────────────
      const slabe = float(stn.z).toVar();
      const h1s = fract(sin(ziarno.mul(91.7).add(floor(czas.mul(9.0)).mul(0.371))).mul(43758.5453));
      const gasnie = float(step(h1s, slabe.mul(0.5))).toVar();
      const migot = float(step(fract(sin(ziarno.mul(37.3).add(floor(czas.mul(6.0)).mul(1.13))).mul(24634.6345)), slabe.mul(0.035))).toVar();
      zapal.addAssign(migot.mul(0.7));
      const drgaj = float(sin(czas.mul(37.0).add(ziarno.mul(53.0))).mul(slabe).mul(cell.mul(0.12))).toVar();

      // ── pęknięcie: czoło od punktu, rysy, pył, odłamki ───────────────────────────────────────────
      const rodzaj = float(0).toVar(), zycieK = float(0).toVar(), goracy = float(0).toVar(), rysa = float(0).toVar();
      const odlot = vec3(0).toVar();
      const skala = float(1).toVar();
      If(sh.w.greaterThanEqual(0.0), () => {
        const dS = float(length(A.xyz.sub(sh.xyz))).toVar();
        const wiekS = float(czas.sub(sh.w).sub(dS.div(max(U.shatA.x, 1.0)))).toVar();
        // rysa na szwach tuż przed czołem i chwilę za nim (losowo ~co czwarta płytka — rysy, nie pełna siatka; powściągliwie)
        const r1 = fract(sin(ziarno.mul(12.9898)).mul(43758.5453));
        rysa.assign(step(r1, 0.25).mul(smoothstep(U.shatB.w.negate(), 0.0, wiekS)).mul(float(1.0).sub(smoothstep(0.0, 0.18, wiekS))).mul(0.55));
        If(wiekS.greaterThanEqual(0.0), () => {
          const r2 = fract(sin(ziarno.mul(78.233)).mul(24634.6345)).toVar();
          const odl = float(step(r2, U.shatB.x)).toVar();
          const zycie = float(mix(mix(U.shatC.x, U.shatC.y, fract(r2.mul(7.31))), mix(U.shatB.y, U.shatB.z, fract(r2.mul(3.17))), odl)).toVar();
          zycieK.assign(clamp(wiekS.div(max(zycie, 0.02)), 0.0, 1.0));
          rodzaj.assign(mix(float(2.0), float(1.0), odl));
          goracy.assign(exp(wiekS.mul(-12.0)));
          // odłamek: lot wzdłuż normalnej (odrzut przy punkcie pęknięcia) + dryf + rozrzut z ziarna, opór
          const kop = float(U.shatA.y.mul(exp(dS.div(max(U.shatA.z, 1.0)).negate())).add(U.shatA.w)).toVar();
          const rz = vec3(fract(r2.mul(11.3)).sub(0.5), fract(r2.mul(17.9)).sub(0.5), fract(r2.mul(23.7)).sub(0.5)).mul(28.0);
          const tl = float(wiekS.mul(float(1.0).sub(wiekS.mul(0.4)).max(0.3))).toVar();
          odlot.assign(Nn.xyz.mul(kop).add(rz).mul(tl).mul(odl));
          // pył: płytka kurczy się do zera; odłamek: obrót udawany ściśnięciem
          skala.assign(mix(zycieK.oneMinus(), float(1.0).sub(zycieK.mul(0.35)).mul(abs(cos(wiekS.mul(3.5).add(r2.mul(6.0))))).max(0.2), odl));
        });
      });

      // ── dziura przebicia (bit binu płytki z rdzenia) ───────────────────────────────────────────────
      const bin = int(A.w).toVar();
      const slowo = uint(DZ.element(slot.mul(SLOWA_DZIUR).add(bin.shiftRight(5)))).toVar();
      const dziura = float(slowo.shiftRight(uint(bin.bitAnd(31))).bitAnd(uint(1))).toVar();

      // energia płytki — bez niej płytka zwija się (zero fragmentów)
      const heatC = float(min(heat, 1.1)).toVar();
      const stressC = float(min(stress, 2.2)).toVar();
      const flashC = float(min(flash.mul(U.flashGain), 1.0)).toVar();
      const zywa = float(obecna.mul(gasnie.oneMinus()).mul(dziura.oneMinus())).toVar();
      const energia = float(heatC.add(stressC).add(flashC).add(zapal).mul(zywa).add(rysa).add(step(0.5, rodzaj).mul(zycieK.oneMinus()))).toVar();
      const widac = float(jest.mul(step(0.003, energia))).toVar();

      // pozycja: wachlarz płytki (środek → narożniki, ściśnięcie odłamka), wgniecenie, fala, drżenie, odlot
      const lok = vec3(mix(A.xyz, A.xyz.add(C.xyz.sub(A.xyz).mul(skala)), naroznik)).toVar();
      const ugiecie = float(dent.mul(U.wgniecenie).negate().add(wave.mul(cell.mul(0.18))).add(drgaj)).toVar();
      lok.addAssign(Nn.xyz.mul(ugiecie));
      lok.addAssign(odlot);
      const p = vec3(dot(r0.xyz, lok), dot(r1.xyz, lok), dot(r2.xyz, lok)).add(pos.xyz).toVar();
      vA.assign(vec4(heatC.mul(zywa), stressC.mul(zywa), flashC.mul(zywa), zapal.mul(zywa)));
      vB.assign(vec4(rodzaj, zycieK, goracy, look.w));
      vR.assign(positionGeometry.y);
      vC.assign(vec4(look.xyz, rysa));
      const klip = vec4(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(p, 1.0)))).toVar();
      return mix(vec4(2.0, 2.0, 2.0, 1.0), klip, widac);
    })();
    m.colorNode = Fn(() => {
      const a = vec4(vA).toVar(), b = vec4(vB).toVar(), c = vec4(vC).toVar();
      const rim = float(clamp(vR, 0.0, 1.0)).toVar();
      const edge = float(smoothstep(0.8, 0.97, rim)).toVar();
      // barwa pola: czerwienieje z HP (jak dawne base = mix(czerwień, barwa, życie))
      const baseC = vec3(mix(vec3(1.0, 0.08, 0.04), c.xyz, clamp(b.w, 0.0, 1.0))).toVar();
      const heat = float(a.x).toVar();
      const hq = float(heat.mul(heat)).toVar();
      const I = float(heat.mul(0.26).add(hq.mul(hq).mul(0.74)).mul(U.heatPeak)).toVar();
      const ramp = vec3(mix(baseC.mul(0.3), baseC, smoothstep(0.0, 0.3, heat))).toVar();
      ramp.assign(mix(ramp, mix(baseC, vec3(0.72, 0.9, 1.0), 0.7), smoothstep(0.3, 0.65, heat)));
      ramp.assign(mix(ramp, vec3(1.0, 0.97, 0.93), smoothstep(0.65, 1.0, heat)));
      const body = float(rim.mul(rim).mul(0.35).add(0.06)).toVar();
      const heatE = ramp.mul(I).mul(body.add(edge.mul(1.3)));
      const st = float(a.y).toVar();
      const breakCol = vec3(1.0, 0.35, 0.22);
      const sCol = vec3(mix(mix(baseC, vec3(0.8, 0.93, 1.0), 0.35), breakCol, c.w)).toVar();
      const stressE = sCol.mul(st.mul(st).mul(0.5).add(st.mul(0.5))).mul(U.stressGain).mul(edge.mul(1.5).add(0.12));
      const flashE = vec3(1.0, 0.97, 0.94).mul(a.z).mul(edge.mul(0.8).add(0.6)).mul(2.6);
      const zapalE = sCol.mul(a.w).mul(edge.mul(1.1).add(0.08));
      const rysaE = breakCol.mul(c.w.mul(edge).mul(1.6));
      const attE = heatE.add(stressE).add(flashE).add(zapalE).add(rysaE);
      // odłamki i pył pęknięcia: jasny brzeg stygnący do ciemnej czerwieni; pył — same linie rys gasnące szybko
      const k = float(b.y).toVar();
      const fade = float(k.oneMinus().mul(k.oneMinus())).toVar();
      const hot = float(b.z).toVar();
      const white = vec3(1.3, 1.15, 1.0);
      const ember = mix(breakCol, vec3(0.5, 0.05, 0.03), smoothstep(0.15, 0.85, k));
      const shardE = mix(ember, white, hot.mul(0.45)).mul(edge.mul(1.45)).add(ember.mul(0.05)).add(white.mul(hot).mul(0.12)).mul(fade);
      // pył: same linie rys, przygaszone (pole pęka i się kruszy — okręt nie wybucha)
      const dustE = breakCol.mul(edge.mul(0.45)).mul(fade).mul(fade);
      const debrisE = mix(shardE, dustE, step(1.5, b.x));
      const E = vec3(mix(attE, debrisE, step(0.5, b.x))).toVar();
      return vec4(clamp(E, vec3(0.0), vec3(40.0)), 1.0);
    })();
    widokWAtmosferze(m, true);
    const mesh = this.mesh = new THREE.Mesh(geometriaPlytki(), m);
    mesh.name = 'tarcze 3D: płytki';
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.renderOrder = 12;
    mesh.visible = false;

    // ── ISKRY: pierścień (CPU pisze przy trafieniu), smuga jak iskry okrętów; pozycja w ramie M slotu ──────────
    this.iskryDane = new Float32Array(ISKRY_3D * ISKRA_3D_FLOAT);
    for (let i = 0; i < ISKRY_3D; i++) this.iskryDane[i * ISKRA_3D_FLOAT + 3] = -1e9;
    const buf = this.iskryBufor = new THREE.InstancedInterleavedBuffer(this.iskryDane, ISKRA_3D_FLOAT, 1);
    buf.clearUpdateRanges = () => {};
    this._rz = [{ start: 0, count: 0 }, { start: 0, count: 0 }];
    this.iskraGlowa = 0; this.iskryUzyte = 0; this._iskryOd = -1; this._iskryN = 0;
    this.iskryKoniec = -Infinity;      // najpóźniejszy koniec życia iskry (czas obrazu) — po nim rysunek i pass tarcz gasną
    const IA = instancedBufferAttribute(buf, 'vec4', ISKRA_3D_FLOAT, 0);   // p0 xyz (rama M), narodziny
    const IB = instancedBufferAttribute(buf, 'vec4', ISKRA_3D_FLOAT, 4);   // v xyz, życie
    const IC = instancedBufferAttribute(buf, 'vec4', ISKRA_3D_FLOAT, 8);   // slot, epoka, żar, rozmiar
    const ID = instancedBufferAttribute(buf, 'vec4', ISKRA_3D_FLOAT, 12);  // opad pola pod styczną [j./s²] xyz, chwila końca łuku [s]
    const vI = varyingProperty('vec4', 'v_tarcza3dIskra');   // u wzdłuż, v w poprzek, żar, gaśnięcie
    const vIC = varyingProperty('vec3', 'v_tarcza3dIskraBarwa');
    const ms = this.iskryMaterial = new THREE.MeshBasicNodeMaterial();
    ms.name = 'tarcze3d/iskry';
    ms.lights = false; ms.fog = false; ms.transparent = true; ms.depthWrite = false; ms.depthTest = true;
    ms.side = THREE.DoubleSide; ms.forceSinglePass = true;
    blendAddytywnePremul(ms);
    ms.vertexNode = Fn(() => {
      const a = vec4(IA).toVar(), b = vec4(IB).toVar(), c = vec4(IC).toVar(), o = vec4(ID).toVar();
      const slot = int(c.x).toVar();
      const sb = slot.mul(SV).toVar();
      const pos = vec4(P.element(sb.add(SLOT_3D.POS))).toVar();
      const r0 = vec4(P.element(sb.add(SLOT_3D.R0))).toVar(), r1 = vec4(P.element(sb.add(SLOT_3D.R1))).toVar(), r2 = vec4(P.element(sb.add(SLOT_3D.R2))).toVar();
      const stn = vec4(P.element(sb.add(SLOT_3D.STAN))).toVar();
      const look = vec4(P.element(sb.add(SLOT_3D.LOOK))).toVar();
      const wiek = float(U.czas.sub(a.w)).toVar();
      const zycie = float(max(b.w, 1e-3)).toVar();
      const zyje = float(step(0.0, wiek).mul(step(wiek, zycie)).mul(step(abs(c.y.sub(stn.w)), 0.5))).toVar();
      const tw = float(clamp(wiek, 0.0, zycie)).toVar();
      // ślizg po polu: opad pola w kierunku iskry (`platPola`), za końcem łuku prosto. Kula o środku w okręcie zawijała
      // iskry w kadłub, bo pole jest długie i płaskie.
      const naPolu = (t) => {
        const s = min(t, o.w);
        return a.xyz.add(b.xyz.mul(t)).add(o.xyz.mul(s.mul(t.mul(2.0).sub(s))));
      };
      const lg = vec3(naPolu(tw)).toVar(), lo = vec3(naPolu(max(tw.sub(U.smuga), 0.0))).toVar();
      const glowa = vec3(dot(r0.xyz, lg), dot(r1.xyz, lg), dot(r2.xyz, lg)).add(pos.xyz).toVar();
      const ogon = vec3(dot(r0.xyz, lo), dot(r1.xyz, lo), dot(r2.xyz, lo)).add(pos.xyz).toVar();
      const cg = vec4(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(glowa, 1.0)))).toVar();
      const co = vec4(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(ogon, 1.0)))).toVar();
      const pol = vec2(screenSize.mul(0.5)).toVar();
      // głowa albo ogon za okiem (w ≤ 0) — iskra ginie (dzielenie przez |w| odbijałoby ją w kadr)
      zyje.mulAssign(step(1e-6, cg.w).mul(step(1e-6, co.w)));
      const wg = float(max(abs(cg.w), 1e-6)).toVar(), wo = float(max(abs(co.w), 1e-6)).toVar();
      const pg = vec2(cg.xy.div(wg).mul(pol)).toVar(), po = vec2(co.xy.div(wo).mul(pol)).toVar();
      const d = vec2(pg.sub(po)).toVar();
      const L = float(length(d)).toVar();
      const kier = vec2(mix(vec2(1.0, 0.0), d.div(max(L, 0.01)), step(0.01, L))).toVar();
      const prost = vec2(kier.y.negate(), kier.x).toVar();
      const w = float(U.szer.mul(c.w)).toVar();
      const wzd = float(positionGeometry.x).toVar(), wpo = float(positionGeometry.y).toVar();
      const pp = vec2(mix(po.sub(kier.mul(w)), pg.add(kier.mul(w)), wzd).add(prost.mul(w.mul(wpo)))).toVar();
      const zc = float(mix(co.z.div(wo), cg.z.div(wg), wzd)).toVar();
      const tt = float(tw.div(zycie)).toVar();
      vI.assign(vec4(wzd, wpo, c.z, float(1.0).sub(smoothstep(0.55, 1.0, tt)).mul(zyje)));
      // barwa: biel na starcie → barwa pola (z HP) pod koniec życia (dawne iskry: heatCol)
      const lCol = mix(vec3(1.0, 0.08, 0.04), look.xyz, clamp(look.w, 0.0, 1.0));
      vIC.assign(mix(vec3(3.9, 4.1, 4.4), lCol.mul(2.3), smoothstep(0.0, 0.55, tt)));
      return mix(vec4(2.0, 2.0, 2.0, 1.0), vec4(pp.div(max(pol, vec2(1.0))), zc, 1.0), zyje);
    })();
    ms.colorNode = Fn(() => {
      const i = vec4(vI).toVar();
      const poprz = float(float(1.0).sub(i.y.mul(i.y))).toVar();
      const glow = float(mix(0.35, 1.0, clamp(i.x, 0.0, 1.0))).toVar();
      const kk = float(clamp(poprz.mul(glow).mul(i.w).mul(i.w).mul(i.z).mul(U.jasnosc), 0.0, 4.0)).toVar();
      return vec4(clamp(vIC.mul(kk), vec3(0.0), vec3(40.0)), 1.0);
    })();
    const gi = new THREE.InstancedBufferGeometry();
    gi.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    gi.setIndex([0, 1, 2, 0, 2, 3]);
    gi.instanceCount = 0;
    gi.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    widokWAtmosferze(ms, true);
    const smesh = this.iskryMesh = new THREE.Mesh(gi, ms);
    smesh.name = 'tarcze 3D: iskry';
    smesh.frustumCulled = false; smesh.castShadow = false; smesh.receiveShadow = false;
    smesh.renderOrder = 13;
    smesh.visible = false;
    this.przepiszStrojenie();
  }

  /** Strojenie (`TARCZE_3D_STROJENIE`) → uniformy. */
  przepiszStrojenie() {
    const T = TARCZE_3D_STROJENIE, U = this.U, s = T.pekanie;
    U.heatPeak.value = T.heatPeak; U.stressGain.value = T.stressGain; U.flashGain.value = T.flashGain;
    U.chlodzenie.value = T.chlodzenie; U.fala.value = T.fala; U.falaTlum.value = T.falaTlum; U.wgniecenie.value = T.wgniecenie; U.zasieg.value = T.zasieg;
    U.shatA.value.set(s.predkosc, s.kick, s.kickR, s.dryf);
    U.shatB.value.set(s.czesc, s.zycieOdl[0], s.zycieOdl[1], s.wyprzedzenie);
    U.shatC.value.set(s.zyciePylu[0], s.zyciePylu[1], 0, 0);
    U.smuga.value = T.smuga; U.szer.value = T.szerokosc; U.jasnosc.value = T.jasnosc;
  }

  /**
   * Model (kształt rdzenia K) → indeks w buforze płytek (raz; płytki z `plytkiTarczy`). Zwraca { indeks, n, h } albo
   * null (pełny bufor modeli).
   */
  zarejestrujModel(K) {
    let w = this.modele.get(K);
    if (w) return w;
    if (this.nModeli >= MODELE_3D) return null;
    const { n, h, dane } = plytkiTarczy(K, POJEMNOSC_3D);
    const indeks = this.nModeli++;
    this.tilesB.value.array.set(dane, indeks * POJEMNOSC_3D * PLYTKA_FLOAT);
    this.tilesB.value.needsUpdate = true;
    w = { indeks, n, h };
    this.modele.set(K, w);
    return w;
  }

  slotVec(s, i) { return this.slotData[s * SLOT_3D_VEC4 + i]; }
  trafVec(s, i, j) { return this.trafData[(s * TRAFIEN_SLOTU + i) * 2 + j]; }
  /** Bity dziur slotu (CPU → GPU przy zmianie). */
  ustawDziury(s, bity) {
    const A = this.dziuryB.value.array, o = s * SLOWA_DZIUR;
    if (bity) for (let i = 0; i < SLOWA_DZIUR; i++) A[o + i] = i < bity.length ? bity[i] : 0;
    else A.fill(0, o, o + SLOWA_DZIUR);
    this.dziuryB.value.needsUpdate = true;
  }
  /** Lista aktywnych slotów (kolejność instancji) → liczba instancji płytek. */
  ustawAktywne(lista, n) {
    for (let k = 0; k < n; k++) this.aktData[k].x = lista[k];
    this.mesh.geometry.instanceCount = n * POJEMNOSC_3D;
    this.mesh.visible = n > 0;
  }

  /**
   * Iskra: punkt i prędkość w ramie M slotu, narodziny (czas obrazu), życie, slot, epoka slotu, żar, rozmiar; ox, oy, oz —
   * opad pola pod płaszczyzną styczną [j./s²], tLuk — chwila, od której iskra leci już prosto [s].
   */
  dodajIskre(x, y, z, vx, vy, vz, t0, zycie, slot, epoka, zar, rozm, ox = 0, oy = 0, oz = 0, tLuk = 0) {
    const i = this.iskraGlowa, o = i * ISKRA_3D_FLOAT, d = this.iskryDane;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t0;
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = zycie;
    d[o + 8] = slot; d[o + 9] = epoka; d[o + 10] = zar; d[o + 11] = rozm;
    d[o + 12] = ox; d[o + 13] = oy; d[o + 14] = oz; d[o + 15] = tLuk;
    if (this._iskryN === 0) this._iskryOd = i;
    this._iskryN++;
    this.iskraGlowa = i + 1 === ISKRY_3D ? 0 : i + 1;
    if (i + 1 > this.iskryUzyte) this.iskryUzyte = i + 1;
    if (t0 + zycie > this.iskryKoniec) this.iskryKoniec = t0 + zycie;
  }
  /**
   * Wysyłka iskier zapisanych od ostatniej klatki (najwyżej dwa zakresy, bez alokacji) i licznik instancji; czas — czas
   * obrazu: po końcu życia ostatniej iskry siatka znika (pass tarcz bez zawartości się pomija).
   */
  wyslijIskry(widac, czas = -Infinity) {
    const n = this._iskryN, F = ISKRA_3D_FLOAT, b = this.iskryBufor;
    this.iskryMesh.geometry.instanceCount = this.iskryUzyte;
    this.iskryMesh.visible = widac && this.iskryUzyte > 0 && czas <= this.iskryKoniec;
    if (!n) return;
    this._iskryN = 0;
    const R = b.updateRanges;
    R.length = 0;
    if (n >= ISKRY_3D) { this._rz[0].start = 0; this._rz[0].count = ISKRY_3D * F; R.push(this._rz[0]); }
    else {
      const lo = this._iskryOd, hi = lo + n;
      this._rz[0].start = lo * F; this._rz[0].count = (Math.min(hi, ISKRY_3D) - lo) * F; R.push(this._rz[0]);
      if (hi > ISKRY_3D) { this._rz[1].start = 0; this._rz[1].count = (hi - ISKRY_3D) * F; R.push(this._rz[1]); }
    }
    b.needsUpdate = true;
  }

  /** Siatki do rozgrzewki (warstwa tarcz, kamera perspektywy — licznik instancji ≥ 2 daje `WARIANT_INSTANCJI`). */
  siatki() { return this._siatki || (this._siatki = [this.mesh, this.iskryMesh]); }
}
