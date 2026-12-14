// NOWA GRA (krok 1, 2026-12-13): ISKRY okrętów na szkielecie w Core3D — pula i materiał z `dema/statki-3d/obraz/iskry.js`
// (bez emisji z komórek dema statki-3d; emisję robi `obrazOkretow.js` z kierunków fizyki `src/okrety-szkielet/obraz/iskryFizyka.js`).
// Pozycje iskier w układzie FIZYKI (małe liczby wokół początku fizyki); siatka wisi w grupie świata okrętów, której
// `position` to początek fizyki w scenie (double na CPU — `modelViewMatrix`).
import * as THREE from 'three/webgpu';
import { Fn, abs, cameraProjectionMatrix, clamp, float, instancedBufferAttribute, length, max, mix, modelViewMatrix, positionGeometry, screenSize, smoothstep, step, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';

/** Barwa żaru z temperatury (kopia `barwaZaru` z `dema/statki-3d/obraz/materialy.js` — skala żaru ran: T ≈ 4 → ~10 HDR). */
export function barwaZaru(T) {
  const t = clamp(T, 0.0, 40.0);
  return vec3(1.0, 0.18, 0.02).mul(smoothstep(0.02, 0.5, t).mul(1.3))
    .add(vec3(1.0, 0.5, 0.1).mul(smoothstep(0.35, 1.4, t).mul(2.4)))
    .add(vec3(1.0, 0.92, 0.78).mul(smoothstep(1.2, 3.2, t).mul(7.0)));
}

export const NASTAWY_ISKIER = Object.freeze({
  max: 12288,            // iskier w pierścieniu (starsze nadpisywane)
  zycieMin: 0.3, zycieMax: 1.5,   // s — życie (rozkład z przewagą krótkich: min + (max − min)·u²)
  naKrok: 1400,          // najwięcej nowych iskier na jedno `stan()` (krok fizyki) — snop przy 800 j/s nie zjada pierścienia
  // ZGNIOT: liczba na komórkę = e / zgniotNa (e = |kop| [j/s]), w granicach zgniotMin…zgniotMax; prędkość wyrzutu
  // zgniotV0 + e · (zgniotK0…zgniotK1)
  zgniotNa: 68, zgniotMin: 1, zgniotMax: 11,
  zgniotV0: 30, zgniotK0: 0.3, zgniotK1: 1.15,
  zgniotPion: 0.85,      // udział składowej pionowej (snop w górę i w dół od płaszczyzny gry)
  zgniotWstecz: 0.35,    // udział kierunku przeciwnego wciskaniu (iskry wyrzucane ze szczeliny)
  // BROŃ: na komórkę, prędkość bronV0…bronV1 + |ped| · bronK (do bronPedMax)
  bronNa: 7, bronV0: 90, bronV1: 320, bronK: 0.6, bronPedMax: 700,
  bronBezPedu: 260,      // j/s — energia cięcia (rzaz bez pędu broni)
  // ROZDARCIE: liczba e / rozdarcieNa (1…rozdarcieMax), prędkość 40 + e · (0,2…0,6)
  rozdarcieNa: 110, rozdarcieMax: 4,
  // ZGNIOT BEZ ŚMIERCI (fałdowanie w styku): prędkość odkształcenia względem sąsiada ponad próg [j/s] → iskry
  odksztProg: 120, odksztNa: 135, odksztMax: 2, odksztNaKrok: 90,
  odksztK: 1.6,          // prędkość wyrzutu: zgniotV0 + odkształcenie × odksztK × (0,4…1,2)
  // ZMIANA STOPNIA ZNISZCZENIA (`fizyka/rany.js`, przyczyna BROŃ): iskier na komórkę na każdy przekroczony stopień,
  // prędkość wyrzutu ranyV0…ranyV1 (półkula górna) + prędkość komórki
  ranyNa: 5, ranyV0: 60, ranyV1: 240,
  // AGENT: 12-02 użytkownik: „troszeczkę za mocne, troszkę mniejsze” — przedtem temperatura 4,2, smuga 0,035, szerokość
  // 1,15, jasność 1,0, zgniotNa 55 / zgniotMax 14, odksztNa 110
  temperatura: 4.05,     // temperatura startu (skala żaru: ≥ 3,2 — biel z bloomem), × (0,8…1,25); test pilnuje startu ≥ 3,2
  smuga: 0.028,          // s — długość smugi w czasie (ślad od miejsca sprzed tylu sekund)
  szerokosc: 1.0,        // px — połowa szerokości smugi (× rozmiar iskry 0,7…1,4)
  jasnosc: 0.72,         // mnożnik barwy
});


/** Liczb Float32 na iskrę (3 × vec4). */
export const ISKRA_FLOAT = 12;
const CZAS_PUSTY = -1e9;
/** Losowań na iskrę w emisji (pakiet). */
const LOSOWAN = 20;

/**
 * PULA ISKIER (czysta — bez GPU): pierścień w `dane` (Float32Array max × 12), głowa zapisu, zakres zmian od ostatniego
 * `zakresy()` (sloty [lo, hi) z zawinięciem — najwyżej dwa odcinki). PRNG mulberry32 (`los()`; emisja liczy go w miejscu).
 */
export class PulaIskier {
  constructor(max = NASTAWY_ISKIER.max, ziarno = 0x51a3c9) {
    this.max = max | 0;
    this.dane = new Float32Array(this.max * ISKRA_FLOAT);
    for (let i = 0; i < this.max; i++) this.dane[i * ISKRA_FLOAT + 3] = CZAS_PUSTY;
    this.glowa = 0;             // następny slot do zapisu
    this.uzyte = 0;             // najwyższy slot kiedykolwiek zapisany + 1 (licznik instancji rysunku)
    this.zapisane = 0;          // zapisanych od ostatniego `zakresy()` (≥ max — cały bufor)
    this.od = 0;                // pierwszy slot zapisany od ostatniego `zakresy()`
    this.calosc = true;         // pierwszy przebieg / czyszczenie: wysyłka całości
    this.doUzytych = false;     // przesunięcie początku pierścienia: wysyłka [0, uzyte) (nie całości)
    // stan PRNG w tablicy typowanej (liczba > 2^31 w polu obiektu to HeapNumber — alokacja na każde losowanie)
    this._s = new Int32Array([ziarno | 0]);
    this._r = new Float64Array(LOSOWAN);   // pakiet losowań jednej iskry (emisja)
    this.licz = { emitowane: 0, wywolania: 0 };
  }
  /** [0, 1) z mulberry32. */
  los() {
    const S = this._s;
    S[0] = (S[0] + 0x6D2B79F5) | 0;
    let t = S[0];
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Wszystkie iskry gasną (reset sceny, nowy taran — zegar obrazu zaczyna od nowa). */
  wyczysc() {
    for (let i = 0; i < this.max; i++) this.dane[i * ISKRA_FLOAT + 3] = CZAS_PUSTY;
    this.glowa = 0; this.zapisane = 0; this.od = 0; this.calosc = true;
  }
  /** Jedna iskra: start (x, y, z) w świecie dema w chwili t0, prędkość, życie, ziarno 0…1, rozmiar, temperatura. */
  dodaj(x, y, z, vx, vy, vz, t0, zycie, ziarno, rozm, temp) {
    const i = this.glowa, o = i * ISKRA_FLOAT, d = this.dane;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t0;
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = zycie;
    d[o + 8] = ziarno; d[o + 9] = rozm; d[o + 10] = temp; d[o + 11] = 0;
    if (this.zapisane === 0) this.od = i;
    this.zapisane++;
    this.glowa = i + 1 === this.max ? 0 : i + 1;
    if (i + 1 > this.uzyte) this.uzyte = i + 1;
    this.licz.emitowane++;
  }
  /**
   * Zakresy slotów do wysyłki od ostatniego wywołania → out [lo0, n0, lo1, n1] (n = 0 — brak odcinka); zeruje licznik.
   * Zwraca liczbę odcinków (0, 1, 2).
   */
  zakresy(out) {
    out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0;
    if (this.calosc) { this.calosc = false; this.doUzytych = false; this.zapisane = 0; out[1] = this.max; return 1; }
    // przesunięty początek: zmienione są tylko sloty [0, uzyte) (zapisy od ostatniej wysyłki też w nim leżą)
    if (this.doUzytych) { this.doUzytych = false; this.zapisane = 0; out[1] = this.uzyte; return this.uzyte > 0 ? 1 : 0; }
    const n = this.zapisane;
    if (n === 0) return 0;
    this.zapisane = 0;
    if (n >= this.max) { out[1] = this.max; return 1; }
    const lo = this.od, hi = lo + n;
    if (hi <= this.max) { out[0] = lo; out[1] = n; return 1; }
    out[0] = lo; out[1] = this.max - lo; out[2] = 0; out[3] = hi - this.max;
    return 2;
  }
}
/** OBRAZ ISKIER: kwad × instancje z pierścienia (jeden rysunek), materiał TSL budowany RAZ; `aktualizuj(czas)` — zegar obrazu i wysyłka zakresów. */
export class IskryObraz {
  constructor({ max = NASTAWY_ISKIER.max, nastawy = NASTAWY_ISKIER, ziarno } = {}) {
    this.N = nastawy;
    this.pula = new PulaIskier(max, ziarno);
    const buf = new THREE.InstancedInterleavedBuffer(this.pula.dane, ISKRA_FLOAT, 1);
    // zakresy wysyłki: dwa stałe obiekty, czyszczenie zakresów po wysyłce wyłączone (lista ustawiana przed każdą)
    this._r0 = { start: 0, count: 0 }; this._r1 = { start: 0, count: 0 };
    buf.clearUpdateRanges = () => {};
    this.bufor = buf;
    this._z = [0, 0, 0, 0];
    this.uCzas = uniform(0);
    this.uSmuga = uniform(nastawy.smuga);
    this.uSzer = uniform(nastawy.szerokosc);
    this.uJasnosc = uniform(nastawy.jasnosc);
    const geo = new THREE.InstancedBufferGeometry();
    // kwad: x — wzdłuż smugi (0 ogon … 1 głowa), y — w poprzek (−1…1)
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.instanceCount = 1;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.material = utworzMaterialIskier(buf, this.uCzas, this.uSmuga, this.uSzer, this.uJasnosc);
    const m = new THREE.Mesh(geo, this.material);
    m.name = 'iskry';
    m.frustumCulled = false;
    m.castShadow = false; m.receiveShadow = false;
    m.renderOrder = 10;
    this.siatka = m;
  }
  /** Przesunięcie i obrót ramy obrazu (świat dema → rama: c, s, tx, ty). */
  ustawRame(r) {
    this.siatka.position.set(r.tx, r.ty, 0);
    this.siatka.rotation.z = Math.atan2(r.s, r.c);
  }
  /** Zegar obrazu i wysyłka slotów zapisanych od poprzedniej klatki (najwyżej dwa zakresy, bez alokacji). */
  aktualizuj(czas) {
    this.uCzas.value = czas;
    const p = this.pula, z = this._z;
    const n = p.zakresy(z);
    this.siatka.geometry.instanceCount = Math.max(1, p.uzyte);
    if (n === 0) return;
    const R = this.bufor.updateRanges, F = ISKRA_FLOAT;
    R.length = 0;
    this._r0.start = z[0] * F; this._r0.count = z[1] * F; R.push(this._r0);
    if (n > 1) { this._r1.start = z[2] * F; this._r1.count = z[3] * F; R.push(this._r1); }
    this.bufor.needsUpdate = true;
  }
  wyczysc() { this.pula.wyczysc(); }
  zwolnij() {
    this.siatka.parent?.remove(this.siatka);
    this.siatka.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Materiał iskier (graf raz): wierzchołek liczy głowę p0 + v·wiek i ogon p0 + v·(wiek − smuga), rzutuje oba na ekran
 * (macierz model-widok three — w double na CPU) i rozpina kwad w px wzdłuż smugi; iskra martwa albo jeszcze nie urodzona —
 * wierzchołek poza bryłą obcinania. Fragment: barwa żaru z temperatury (T start × (1 − wiek/życie)²), miękki profil
 * w poprzek, jaśniejsza głowa, gaśnięcie pod koniec życia. Wyjście z clampem (bez NaN w HDR).
 */
export function utworzMaterialIskier(buf, uCzas, uSmuga, uSzer, uJasnosc) {
  const A = instancedBufferAttribute(buf, 'vec4', ISKRA_FLOAT, 0);
  const B = instancedBufferAttribute(buf, 'vec4', ISKRA_FLOAT, 4);
  const C = instancedBufferAttribute(buf, 'vec4', ISKRA_FLOAT, 8);
  const vUV = varyingProperty('vec2', 'v_iskraUV');
  const vT = varyingProperty('vec2', 'v_iskraT');      // (temperatura, gaśnięcie)
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'statki3d/iskry';
  m.lights = false;
  m.fog = false;
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = true;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  blendAddytywnePremul(m);
  m.vertexNode = Fn(() => {
    const a = vec4(A).toVar(), b = vec4(B).toVar(), c = vec4(C).toVar();
    const wiek = float(uCzas.sub(a.w)).toVar();
    const zycie = float(max(b.w, 1e-3)).toVar();
    const zyje = float(step(0.0, wiek).mul(step(wiek, zycie))).toVar();
    const tw = float(clamp(wiek, 0.0, zycie)).toVar();
    const glowa = vec3(a.xyz.add(b.xyz.mul(tw))).toVar();
    const ogon = vec3(a.xyz.add(b.xyz.mul(max(tw.sub(uSmuga), 0.0)))).toVar();
    const cg = vec4(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(glowa, 1.0)))).toVar();
    const co = vec4(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(ogon, 1.0)))).toVar();
    const pol = vec2(screenSize.mul(0.5)).toVar();
    const wg = float(max(abs(cg.w), 1e-6)).toVar(), wo = float(max(abs(co.w), 1e-6)).toVar();
    const pg = vec2(cg.xy.div(wg).mul(pol)).toVar(), po = vec2(co.xy.div(wo).mul(pol)).toVar();
    const d = vec2(pg.sub(po)).toVar();
    const L = float(length(d)).toVar();
    const jest = float(step(0.01, L)).toVar();
    const kier = vec2(mix(vec2(1.0, 0.0), d.div(max(L, 0.01)), jest)).toVar();
    const prost = vec2(kier.y.negate(), kier.x).toVar();
    const w = float(uSzer.mul(c.y)).toVar();
    const wzdluz = float(positionGeometry.x).toVar(), wpoprz = float(positionGeometry.y).toVar();
    const p = vec2(mix(po.sub(kier.mul(w)), pg.add(kier.mul(w)), wzdluz).add(prost.mul(w.mul(wpoprz)))).toVar();
    const zc = float(mix(co.z.div(wo), cg.z.div(wg), wzdluz)).toVar();
    const klip = vec4(p.div(max(pol, vec2(1.0))), zc, 1.0).toVar();
    const tt = float(tw.div(zycie)).toVar();
    const jeszcze = float(tt.oneMinus()).toVar();
    vUV.assign(vec2(wzdluz, wpoprz));
    vT.assign(vec2(c.z.mul(jeszcze).mul(jeszcze), float(1.0).sub(smoothstep(0.72, 1.0, tt)).mul(zyje)));
    return mix(vec4(2.0, 2.0, 2.0, 1.0), klip, zyje);
  })();
  m.colorNode = Fn(() => {
    const poprz = float(float(1.0).sub(vUV.y.mul(vUV.y))).toVar();
    const glow = float(mix(0.35, 1.0, clamp(vUV.x, 0.0, 1.0))).toVar();
    const k = float(clamp(poprz.mul(glow).mul(vT.y).mul(uJasnosc), 0.0, 4.0)).toVar();
    return vec4(clamp(barwaZaru(vT.x).mul(k), vec3(0.0), vec3(60.0)), 1.0);
  })();
  return m;
}
