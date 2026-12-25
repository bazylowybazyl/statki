// PODGLĄD ŚWIATEŁ OKRĘTÓW: zamrożona kopia dawnych świateł nowej gry (commit 4e9c945b) do porównania „nowe / stare” w
// dema/swiatla-okretow.html. Gra tego nie ładuje. Nie poprawiać; znika razem z wyborem „stare” po decyzji użytkownika.
// src/3d/snopy/snopy3D.js — SNOPY ŚWIATŁA 3D (2026-12-09, zgłoszenie użytkownika: „światło oświetla kadłuby OK,
// ale snopów nie widzę — widzę dopiero, jak oddalę kamerę”; decyzja: „od razu w grze”).
//
// Reflektor to światło w siatce świateł gry (Core3D.fx.grid): oświetla kadłuby, skały, pył i gaz, ale SNOP powstawał
// tylko w ośrodku (pył pasa, gaz, mgiełka hali K-7) — w pustej przestrzeni nie było go wcale, a przy Ziemi pojawiał się
// dopiero wtedy, gdy oddalony kadr budził pas (pył pasa ma podstawę gęstości w całym kadrze). Ten moduł DOKŁADA snop
// jako bryłę 3D: każdy reflektor siatki (stożek nie szerszy niż `maxHalfDeg`) dostaje stożek w passie gry, a shader
// liczy światło rozproszone w rzadkiej mgiełce wzdłuż promienia kamery przez stożek (przecięcie promienia ze stożkiem
// i kulą zasięgu, kwadratura Gaussa po cięciwie — `SNOPY_GAUSS` węzłów): miękki profil w poprzek (jasna oś, brzeg do zera na stożku
// zewnętrznym), zanik z odległością (bliskie pole przy lampie), faza Henyeya–Greensteina, faktura pyłu w świecie.
// Kamera pochylona (ścięcie w macierzy rzutu) i kamery 3D — kierunek promienia z macierzy rzutu (wzór GasVolume._rayView).
// Test głębi bez zapisu: kadłub przed snopem go zasłania.
//
// Gdzie snopy już są: w pyle pasa asteroid snop liczy ośrodek pasa (volumetrics.js — z cieniami skał), więc reflektor
// stojący w pyle pasa (gęstość ośrodka przy lampie — `getBeltMedium().dustAt`) snopu 3D nie dostaje (zanik
// `dustFrom` → `dustTo`). Mgiełka hali K-7 i gaz zostają bez zmian (snop 3D dokłada się do nich).
//
// Dane: indeks światła w siatce i waga na snop (bufor storage, `SNOPY_MAX`), światło (pozycja, zasięg, barwa, oś,
// stożek) shader czyta wprost z bufora siatki — jeden rysunek na wszystkie snopy. Pozycje LOKALNE siatki (scena −
// początek), siatka w `mesh.position` = początek siatki (double; three składa modelViewMatrix na CPU).
//
// NOWA GRA (kamera perspektywy, prawdziwa wysokość): siatka świateł trzyma z sceny wprost, a okręt nad planetą lata miliony
// jednostek nad płaszczyzną gry, więc `mesh.position.z` to okrągła wysokość pierwszego snopu (`U.zBaza`) i do macierzy idą małe
// liczby. Kamera może wlecieć w snop: wtedy przednie ściany stożka są za nią. Wierzchołki takiego snopu są odbite (zostają
// ściany dalekie), leżą na bliskiej płaszczyźnie (nie zasłania ich kadłub za lampą), a promień liczy się od oka.
// Strojenie: `SNOPY_TUNE` (konsola strony: `(await import('/src/3d/snopy/snopy3D.js')).SNOPY_TUNE`).
import * as THREE from 'three/webgpu';
import {
  Fn, If, Discard, float, uint, vec2, vec3, vec4, uniform, attributeArray, instanceIndex, positionGeometry,
  modelViewMatrix, varyingProperty, cameraProjectionMatrix, cameraWorldMatrix,
  normalize, cross, dot, length, max, min, sqrt, abs, clamp, select, floor, fract, mix, pow, step
} from 'three/tsl';
import { Core3D } from '../../../src/3d/core3d.js';
import { LIGHT_FLOATS } from '../../../src/3d/fx/lightGrid.js';
import { blendAddytywnePremul } from '../../../src/3d/tsl/mieszanie.js';
import { WARIANT_INSTANCJI } from '../../../src/3d/rozgrzewka.js';
import { getBeltMedium } from '../../../src/3d/asteroids/beltMedium.js';

/** Snopów na klatkę (najmocniejsze: moc × zasięg × waga). */
export const SNOPY_MAX = 48;
/** Węzły kwadratury Gaussa–Legendre'a wzdłuż cięciwy promienia w stożku (stała grafu). */
export const SNOPY_GAUSS = 5;
const GAUSS_X = [-0.906179845938664, -0.538469310105683, 0, 0.538469310105683, 0.906179845938664];
const GAUSS_W = [0.236926885056189, 0.478628670499366, 0.568888888888889, 0.478628670499366, 0.236926885056189];
/** Boków stożka (siatka opisana na stożku: promień ÷ cos(π / boki)). */
export const SNOPY_SIDES = 24;
/** Okres siatki szumu faktury [komórki] — szum zawija się co tyle komórek (faza początku w double na CPU). */
export const SNOPY_NOISE_PERIOD = 256;
/** Krok wysokości siatki snopów [j.] i wysokość, od której siatka się podnosi. */
const Z_KROK = 1024;
const Z_OD = 8192;
/** Wysokość siatki snopów dla lampy na wysokości `z`: 0 przy płaszczyźnie gry, dalej wielokrotność `Z_KROK`. */
export const wysokoscSnopow = (z) => (Math.abs(z) < Z_OD || !Number.isFinite(z) ? 0 : Math.round(z / Z_KROK) * Z_KROK);

export const SNOPY_TUNE = {
  enabled: true,
  gain: 0.16,          // jasność snopu × moc światła siatki (barwa × moc)
  maxHalfDeg: 62,      // reflektor szerszy (pół kąta) — bez snopu (dookólne nigdy)
  minRange: 250,       // [j.] krótszy zasięg — bez snopu
  minPower: 0.03,      // najsłabsza składowa barwy × moc
  near: 0.012,         // bliskie pole przy lampie (ułamek zasięgu): snop zaczyna się przy samej lampie
  fade: 1.6,           // zanik z odległością: 1 / (1 + fade · d / zasięg)
  phaseG: 0.3,         // faza (Schlick ≈ HG; patrząc pod światło jaśniej), zmieszana z izotropową
  phaseMix: 0.6,
  profile: 2,          // profil w poprzek: t^profile, t ≈ 1 − (kąt / pół kąta)² (2 — miękki brzeg, jasna oś)
  noise: 0.8,          // kontrast faktury pyłu (0 — gładki snop)
  noiseScale: 900,     // [j.] komórka szumu (druga oktawa × 0,37)
  drift: [11, 5],      // [j./s] dryf faktury (świat gry: x, y)
  knee: 0.6,           // kolano jasności: rgb / (1 + knee · lum) — nakładające się snopy nie bieleją do bloomu
  dustFrom: 0.03,      // gęstość ośrodka pasa przy lampie: od tej snop 3D gaśnie …
  dustTo: 0.12         // … do zera (snop liczy ośrodek pasa)
};

const PERIOD = SNOPY_NOISE_PERIOD;

function smooth01(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Wybór snopów z puli siatki (CPU, bez alokacji): reflektory nie szersze niż `maxHalfDeg`, z zasięgiem i mocą,
 * waga 1 − zanik w pyle pasa przy lampie (`dustAt(x, y)` lokalnie; brak — 1). Przy przepełnieniu zostają najmocniejsze
 * (moc × zasięg × waga). Wynik: `outIdx[k]` = indeks światła, `outW[k]` = waga; zwraca liczbę snopów.
 * @param {Float32Array} L tablica świateł siatki (LIGHT_FLOATS na światło)
 */
export function collectBeams(L, count, outIdx, outW, outScore, cap, tune = SNOPY_TUNE, dustAt = null) {
  const minCos = Math.cos((tune.maxHalfDeg * Math.PI) / 180);
  let n = 0;
  let minAt = -1;
  for (let i = 0; i < count; i++) {
    const o = i * LIGHT_FLOATS;
    const co = L[o + 11];
    if (!(co >= minCos)) continue;          // dookólne (−2) i szersze niż limit
    const range = L[o + 3];
    if (!(range >= tune.minRange)) continue;
    const p = Math.max(L[o + 4], L[o + 5], L[o + 6]);
    if (!(p >= tune.minPower)) continue;
    let w = 1;
    if (dustAt) w = 1 - smooth01(tune.dustFrom, tune.dustTo, dustAt(L[o], L[o + 1]));
    if (!(w > 0.01)) continue;
    const score = p * range * w;
    if (n < cap) {
      outIdx[n] = i; outW[n] = w; outScore[n] = score;
      n++;
      if (n === cap) minAt = -1;
      continue;
    }
    if (minAt < 0) {
      minAt = 0;
      for (let k = 1; k < n; k++) if (outScore[k] < outScore[minAt]) minAt = k;
    }
    if (score > outScore[minAt]) {
      outIdx[minAt] = i; outW[minAt] = w; outScore[minAt] = score;
      minAt = -1;
    }
  }
  return n;
}

/**
 * Lustro CPU przecięcia promienia ze snopem (ta sama arytmetyka co shader): O — punkt startu względem wierzchołka
 * stożka, D — kierunek promienia (jednostkowy), a — oś (jednostkowa), cosO — cos pół kąta, R — zasięg.
 * Zwraca [t0, t1] (t ≥ 0, część stożka po stronie osi wewnątrz kuli zasięgu) albo null.
 */
export function beamSpanCpu(O, D, a, cosO, R, out = [0, 0]) {
  const OA = O[0] * a[0] + O[1] * a[1] + O[2] * a[2];
  const DA = D[0] * a[0] + D[1] * a[1] + D[2] * a[2];
  const OD = O[0] * D[0] + O[1] * D[1] + O[2] * D[2];
  const OO = O[0] * O[0] + O[1] * O[1] + O[2] * O[2];
  const c2 = cosO * cosO;
  const qa = DA * DA - c2;
  const qb = OA * DA - c2 * OD;
  const qc = OA * OA - c2 * OO;
  const disc = qb * qb - qa * qc;
  if (!(disc >= 0)) return null;
  const sq = Math.sqrt(disc);
  const qs = Math.abs(qa) < 1e-6 ? (qa < 0 ? -1e-6 : 1e-6) : qa;
  const r1 = (-qb - sq) / qs;
  const r2 = (-qb + sq) / qs;
  const lo = Math.min(r1, r2);
  const hi = Math.max(r1, r2);
  let c0;
  let c1;
  if (qa < 0) {
    if (!(OA + DA * (lo + hi) * 0.5 > 0)) return null;   // przedział na drugiej połowie stożka podwójnego
    c0 = lo; c1 = hi;
  } else if (DA > 0) {
    c0 = hi; c1 = 1e9;
  } else {
    c0 = -1e9; c1 = lo;
  }
  const d2 = OD * OD - (OO - R * R);
  if (!(d2 >= 0)) return null;
  const s = Math.sqrt(d2);
  const t0 = Math.max(Math.max(c0, -OD - s), 0);
  const t1 = Math.min(c1, -OD + s);
  if (!(t1 > t0)) return null;
  out[0] = t0; out[1] = t1;
  return out;
}

/**
 * Lustro CPU shadera: czy oko `C` (względem wierzchołka stożka) stoi w snopie albo tak blisko, że bliska płaszczyzna kamery
 * ucięłaby jego przednie ściany. `zapas` [j.] — z bliskiej płaszczyzny.
 */
export function okoWSnopie(C, a, cosO, R, zapas = 0) {
  const wzdluz = C[0] * a[0] + C[1] * a[1] + C[2] * a[2];
  const r2 = C[0] * C[0] + C[1] * C[1] + C[2] * C[2] - wzdluz * wzdluz;
  const c = Math.min(0.9999, Math.max(0.2, cosO)), dl = R * 1.02;
  const tg = Math.sqrt(1 - c * c) / c / Math.cos(Math.PI / SNOPY_SIDES);
  return wzdluz > -zapas && wzdluz < dl + zapas && Math.sqrt(Math.max(0, r2)) < Math.max(0, wzdluz) * tg + zapas;
}

/** Stożek jednostkowy: wierzchołek w 0, oś +z, podstawa z = 1 o promieniu 1 (ściany na zewnątrz). */
function coneGeometry(sides = SNOPY_SIDES) {
  const pos = [0, 0, 0];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    pos.push(Math.cos(a), Math.sin(a), 1);
  }
  pos.push(0, 0, 1);
  const cap = sides + 1;
  const idx = [];
  for (let i = 0; i < sides; i++) {
    const p = 1 + i;
    const q = 1 + ((i + 1) % sides);
    idx.push(0, q, p);        // bok (normalna na zewnątrz)
    idx.push(cap, p, q);      // podstawa (+z)
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.instanceCount = 0;
  return g;
}

/** hash12 (Hoskins) — wartość 0..1 dla punktu kraty (liczby całkowite 0..PERIOD). */
const hash12 = (p) => {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar();
  p3.addAssign(dot(p3, p3.yzx.add(33.33)));
  return fract(p3.x.add(p3.y).mul(p3.z));
};

/** Szum wartości 2D zawijany co PERIOD komórek (q — współrzędna w komórkach, z fazą początku). */
const valueNoise2 = (q) => {
  const i = floor(q).toVar();
  const f = q.sub(i).toVar();
  const u = f.mul(f).mul(vec2(3.0).sub(f.mul(2.0))).toVar();
  const i0 = i.sub(floor(i.div(PERIOD)).mul(PERIOD)).toVar();
  const i1 = i0.add(1.0).toVar();
  i1.assign(i1.sub(floor(i1.div(PERIOD)).mul(PERIOD)));
  const a = hash12(i0);
  const b = hash12(vec2(i1.x, i0.y));
  const c = hash12(vec2(i0.x, i1.y));
  const d = hash12(i1);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
};

class SnopySystem {
  constructor() {
    this.tune = SNOPY_TUNE;
    this.ready = false;
    this.mesh = null;
    this.step = null;
    this._idx = new Int32Array(SNOPY_MAX);
    this._w = new Float32Array(SNOPY_MAX);
    this._score = new Float32Array(SNOPY_MAX);
    this.stats = { beams: 0, candidates: 0, inBelt: 0 };
  }

  /** Siatka, materiał, krok Core3D.fx i wpis rozgrzewki — raz (strona w trybie off i worker renderu). */
  ensure() {
    if (this.ready) return true;
    if (!Core3D.isInitialized || !Core3D.scene || !Core3D.fx || !Core3D.fx.grid) return false;
    const grid = Core3D.fx.grid;
    this.grid = grid;
    this.beamNode = attributeArray(SNOPY_MAX, 'vec4').setName('snopy3DBeams').toReadOnly();
    this.beamData = this.beamNode.value.array;
    this._range = { start: 0, count: this.beamData.length };
    const attr = this.beamNode.value;
    attr.updateRanges.length = 0;
    attr.updateRanges.push(this._range);
    attr.clearUpdateRanges = () => {};
    this.U = {
      gain: uniform(SNOPY_TUNE.gain),
      near: uniform(SNOPY_TUNE.near),
      fade: uniform(SNOPY_TUNE.fade),
      schK: uniform(0),
      phaseMix: uniform(SNOPY_TUNE.phaseMix),
      noise: uniform(SNOPY_TUNE.noise),
      invScale: uniform(1 / SNOPY_TUNE.noiseScale),
      noiseOff: uniform(new THREE.Vector4(0, 0, 0, 0)),
      knee: uniform(SNOPY_TUNE.knee),
      profile: uniform(SNOPY_TUNE.profile),
      zBaza: uniform(0),
      zapasOka: uniform(4)
    };
    this.mesh = this._buildMesh(grid);
    Core3D.scene.add(this.mesh);
    this.step = Core3D.addFxStep({ name: 'snopy 3D', update: (ctx) => this._update(ctx) });
    if (Core3D.warmup && typeof Core3D.warmup.add === 'function') {
      Core3D.warmup.add({ name: 'snopy 3D', objects: () => [this.mesh], phase: 'loading', variant: WARIANT_INSTANCJI });
    }
    this.ready = true;
    return true;
  }

  _buildMesh(grid) {
    const U = this.U;
    const lights = grid.lightNode;
    const beams = this.beamNode;
    const vLocal = varyingProperty('vec3', 'vSnopLocal');
    const vBeam = varyingProperty('vec3', 'vSnopBeam');     // indeks światła, waga, oko w snopie (1)
    const vView = varyingProperty('vec3', 'vSnopWidok');
    const lampa = (L0) => L0.xyz.sub(vec3(0.0, 0.0, U.zBaza));
    const oko = () => grid.camLocal.sub(vec3(0.0, 0.0, U.zBaza));
    const circ = 1 / Math.cos(Math.PI / SNOPY_SIDES);
    const mat = new THREE.NodeMaterial();
    mat.name = 'Snopy3D';
    mat.transparent = true;
    mat.depthWrite = false;
    mat.depthTest = true;
    mat.side = THREE.FrontSide;
    mat.lights = false;
    mat.fog = false;
    blendAddytywnePremul(mat);
    // Wierzchołek: stożek opisany na stożku reflektora (oś, pół kąta, zasięg z bufora siatki).
    mat.vertexNode = Fn(() => {
      const rec = beams.element(instanceIndex).toVar();
      const li = uint(rec.x.add(0.5)).mul(uint(4)).toVar();
      const L0 = lights.element(li).toVar();
      const L2 = lights.element(li.add(uint(2))).toVar();
      const ax = normalize(L2.xyz).toVar();
      const ref = select(abs(ax.z).lessThan(0.9), vec3(0.0, 0.0, 1.0), vec3(1.0, 0.0, 0.0));
      const u = normalize(cross(ax, ref)).toVar();
      const v = cross(ax, u).toVar();
      const c = clamp(L2.w, 0.2, 0.9999).toVar();
      const tanT = sqrt(float(1.0).sub(c.mul(c))).div(c);
      const len = L0.w.mul(1.02).toVar();
      const rad = len.mul(tanT).mul(circ).toVar();
      const q = positionGeometry;
      const W = lampa(L0).toVar();
      // oko w snopie (lustro `okoWSnopie`; kamera ortho — nigdy): odbicie w osi u odwraca kolejność wierzchołków
      const C = oko().sub(W).toVar();
      const wzdluz = dot(C, ax).toVar();
      const bok = sqrt(max(dot(C, C).sub(wzdluz.mul(wzdluz)), 0.0));
      const wSnopie = cameraProjectionMatrix.element(3).w.lessThan(0.5)
        .and(wzdluz.greaterThan(U.zapasOka.negate())).and(wzdluz.lessThan(len.add(U.zapasOka)))
        .and(bok.lessThan(max(wzdluz, 0.0).mul(tanT).mul(circ).add(U.zapasOka)));
      const wsr = select(wSnopie, float(1.0), float(0.0)).toVar();
      const p = W.add(u.mul(q.x.mul(wsr.mul(-2.0).add(1.0))).add(v.mul(q.y)).mul(rad)).add(ax.mul(q.z.mul(len))).toVar();
      const widok = modelViewMatrix.mul(vec4(p, 1.0)).xyz.toVar();
      vLocal.assign(p);
      vView.assign(widok);
      vBeam.assign(vec3(rec.xy, wsr));
      const clip = cameraProjectionMatrix.mul(vec4(widok, 1.0)).toVar();
      return vec4(clip.xy, mix(clip.z, float(0.0), wsr), clip.w);
    })();
    mat.fragmentNode = Fn(() => {
      const li = uint(vBeam.x.add(0.5)).mul(uint(4)).toVar();
      const L0 = lights.element(li).toVar();
      const L1 = lights.element(li.add(uint(1))).toVar();
      const L2 = lights.element(li.add(uint(2))).toVar();
      const R = max(L0.w, 1.0).toVar();
      const ax = normalize(L2.xyz).toVar();
      const cosO = L2.w.toVar();
      // Kierunek promienia piksela (widok → scena; ścięcie pochylonej kamery z macierzy rzutu — jak GasVolume._rayView).
      const PM = cameraProjectionMatrix;
      const ortho = PM.element(3).w.greaterThan(0.5);
      const k = vec3(0.0).toVar();
      k.assign(vec3(PM.element(1).y, PM.element(2).y, PM.element(3).y));
      const relEye = vec3(0.0).toVar();
      relEye.assign(select(abs(k.z).greaterThan(0.0), vView.sub(vec3(0.0, k.z.negate().div(k.x), 0.0)), vView));
      const rdV = vec3(0.0).toVar();
      rdV.assign(select(ortho,
        select(abs(k.y).greaterThan(0.0), normalize(vec3(0.0, k.y, k.x.negate())), vec3(0.0, 0.0, -1.0)),
        normalize(relEye)));
      const D = vec3(0.0).toVar();
      D.assign(normalize(cameraWorldMatrix.mul(vec4(rdV, 0.0)).xyz));
      // Przedział promienia w stożku (połowa po stronie osi) i w kuli zasięgu — lustro beamSpanCpu.
      const W = lampa(L0).toVar();
      const O = mix(vLocal, oko(), step(0.5, vBeam.z)).sub(W).toVar();
      const OA = dot(O, ax).toVar();
      const DA = dot(D, ax).toVar();
      const OD = dot(O, D).toVar();
      const OO = dot(O, O).toVar();
      const c2 = cosO.mul(cosO).toVar();
      const qa = DA.mul(DA).sub(c2).toVar();
      const qb = OA.mul(DA).sub(c2.mul(OD)).toVar();
      const qc = OA.mul(OA).sub(c2.mul(OO)).toVar();
      const disc = qb.mul(qb).sub(qa.mul(qc)).toVar();
      const d2 = OD.mul(OD).sub(OO.sub(R.mul(R))).toVar();
      If(disc.lessThan(0.0).or(d2.lessThan(0.0)), () => { Discard(); });
      const sq = sqrt(max(disc, 0.0)).toVar();
      const qs = select(abs(qa).lessThan(1e-6), select(qa.lessThan(0.0), float(-1e-6), float(1e-6)), qa).toVar();
      const r1 = qb.negate().sub(sq).div(qs).toVar();
      const r2 = qb.negate().add(sq).div(qs).toVar();
      const lo = min(r1, r2).toVar();
      const hi = max(r1, r2).toVar();
      const c0 = float(0.0).toVar();
      const c1 = float(0.0).toVar();
      If(qa.lessThan(0.0), () => {
        If(OA.add(DA.mul(lo.add(hi).mul(0.5))).lessThanEqual(0.0), () => { Discard(); });
        c0.assign(lo); c1.assign(hi);
      }).ElseIf(DA.greaterThan(0.0), () => {
        c0.assign(hi); c1.assign(1e9);
      }).Else(() => {
        c0.assign(-1e9); c1.assign(lo);
      });
      const s = sqrt(max(d2, 0.0)).toVar();
      const t0 = max(max(c0, OD.negate().sub(s)), 0.0).toVar();
      const t1 = min(c1, OD.negate().add(s)).toVar();
      If(t1.lessThanEqual(t0), () => { Discard(); });
      // Całka po cięciwie [t0, t1]: kwadratura Gaussa–Legendre'a (SNOPY_GAUSS węzłów) — funkcja gładka, więc 5 węzłów
      // daje więcej niż 14 równych próbek z ditherem i bez szumu (w hali K-7 kilkanaście nakładających się snopów —
      // koszt piksela rośnie z liczbą próbek). Faktura pyłu raz na piksel (w środku cięciwy), faza Schlicka zamiast HG.
      const half = t1.sub(t0).mul(0.5).toVar();
      const mid = t0.add(half).toVar();
      const toCam = D.negate().toVar();
      const sk = U.schK;
      const sk1 = float(1.0).sub(sk.mul(sk)).toVar();
      const acc = float(0.0).toVar();
      for (let gi = 0; gi < GAUSS_X.length; gi++) {
        const X = O.add(D.mul(mid.add(half.mul(GAUSS_X[gi])))).toVar();
        const dist = max(length(X), 1e-3).toVar();
        const x = dist.div(R).toVar();
        const win = clamp(float(1.0).sub(x.mul(x)), 0.0, 1.0);
        // profil w poprzek snopu: t = (cos − cos zewn.) / (1 − cos zewn.) ≈ 1 − (kąt / pół kąta)², jasność t^profile —
        // miękki brzeg zamiast płaskiego środka ze stożkiem wewnętrznym siatki (snop wyglądał jak bryła)
        const tc = clamp(dot(X, ax).div(dist).sub(cosO).div(max(float(1.0).sub(cosO), 1e-5)), 0.0, 1.0);
        const cone = pow(tc, U.profile);
        const fall = float(1.0).div(x.add(U.near)).div(float(1.0).add(U.fade.mul(x)));
        const den = float(1.0).sub(sk.mul(dot(X, toCam).div(dist)));
        const ph = mix(float(1.0), sk1.div(max(den.mul(den), 1e-4)), U.phaseMix);
        acc.addAssign(win.mul(win).mul(cone).mul(fall).mul(ph).mul(GAUSS_W[gi]));
      }
      // faktura pyłu w świecie (komórki szumu z fazą początku siatki — U.noiseOff, double na CPU)
      const Pm = O.add(D.mul(mid)).xy.add(L0.xy).mul(U.invScale).toVar();
      const n1 = valueNoise2(Pm.add(U.noiseOff.xy));
      const n2 = valueNoise2(Pm.mul(2.7).add(U.noiseOff.zw));
      const nz = n1.mul(0.65).add(n2.mul(0.35));
      const dens = max(float(1.0).add(U.noise.mul(nz.sub(0.5)).mul(2.0)), 0.0);
      const dt = half.mul(dens).toVar();
      const col = L1.xyz.mul(acc.mul(dt.div(R)).mul(U.gain).mul(vBeam.y)).mul(this.grid.gain).toVar();
      const lum = max(max(col.x, col.y), col.z);
      const out = col.div(lum.mul(U.knee).add(1.0)).toVar();
      return vec4(out, 0.0);
    })();
    const geo = coneGeometry();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Snopy3D';
    mesh.frustumCulled = false;
    mesh.renderOrder = 30;
    mesh.layers.set(0);
    mesh.visible = false;
    mesh.matrixAutoUpdate = true;
    return mesh;
  }

  _hide() {
    if (this.mesh) {
      this.mesh.visible = false;
      this.mesh.geometry.instanceCount = 0;
    }
    this.stats.beams = 0;
  }

  _update(ctx) {
    const T = this.tune;
    const grid = ctx?.grid || this.grid;
    if (!T.enabled || !grid || !(grid.count > 0)) { this._hide(); return; }
    const medium = getBeltMedium();
    const dustAt = medium && typeof medium.dustAt === 'function' && medium.U?.on?.value > 0.5 ? medium.dustAt : null;
    const n = collectBeams(grid.lights, grid.count, this._idx, this._w, this._score, SNOPY_MAX, T, dustAt);
    this.stats.candidates = grid.count;
    this.stats.inBelt = dustAt ? 1 : 0;
    if (n === 0) { this._hide(); return; }
    const B = this.beamData;
    for (let k = 0; k < n; k++) {
      B[k * 4] = this._idx[k];
      B[k * 4 + 1] = this._w[k];
      B[k * 4 + 2] = 0;
      B[k * 4 + 3] = 0;
    }
    this._range.count = n * 4;
    this.beamNode.value.needsUpdate = true;
    const U = this.U;
    U.gain.value = T.gain;
    U.near.value = Math.max(1e-3, T.near);
    U.fade.value = Math.max(0, T.fade);
    const g = Math.max(-0.9, Math.min(0.9, T.phaseG));
    U.schK.value = 1.55 * g - 0.55 * g * g * g;    // faza Schlicka ≈ HG(g)
    U.phaseMix.value = T.phaseMix;
    U.noise.value = T.noise;
    U.invScale.value = 1 / Math.max(1, T.noiseScale);
    U.knee.value = T.knee;
    U.profile.value = Math.max(0.5, T.profile);
    // Faza szumu: (początek siatki + dryf) / komórka, mod okres (double). Scena: x = x gry, y = −y gry.
    const time = Number(ctx?.time) || 0;
    const sx = grid.originX + T.drift[0] * time;
    const sy = grid.originY - T.drift[1] * time;
    const c1 = Math.max(1, T.noiseScale);
    const c2 = c1 / 2.7;
    const wrap = (v) => v - Math.floor(v / PERIOD) * PERIOD;
    U.noiseOff.value.set(wrap(sx / c1), wrap(sy / c1), wrap(sx / c2), wrap(sy / c2));
    const mesh = this.mesh;
    mesh.geometry.instanceCount = n;
    mesh.visible = true;
    // Siatka w początku siatki świateł (dane lokalne) — macierz świata od razu (Core3D liczy macierze przed krokami).
    const ox = grid.originX;
    const oy = grid.originY;
    const oz = wysokoscSnopow(grid.lights[this._idx[0] * LIGHT_FLOATS + 2]);
    U.zBaza.value = oz;
    U.zapasOka.value = 2 + 1.6 * (Number(typeof Core3D.getPassCamera === 'function' ? Core3D.getPassCamera(true)?.near : 0) || 0);
    mesh.position.set(ox, oy, oz);
    mesh.updateMatrixWorld();
    this.stats.beams = n;
  }
}

export const Snopy3D = new SnopySystem();

/** Wołane przy rozgrzewce kadłubów (strona w trybie off i worker renderu), w nowej grze ze startu modułu reflektorów. */
export function ensureSnopy3D() {
  return Snopy3D.ensure();
}
