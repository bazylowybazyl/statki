// Generator statków 3D — ŁADUNEK RUDY: OBRAZ ZIAREN W LOCIE (three + TSL; rysuje stan `PulaZiaren` z `ladunek/ruda.js`,
// niczego nie dolicza).
//
// JEDNA partia instancji (jeden rysunek): bryłka rudy (`ladunek/bryla.js` — wielościan z generatora bryłek huty, cztery
// kroje) × wiersze puli. Tor w shaderze, jak bryły złomu: środek p0 + v (t − t0), obrót ω (t − t0) po orientacji startowej
// o (oba wzorem Rodriguesa), wielkość z cech ziarna jak w hucie (skala 0,74…1,2 × promień rudy, krój 3 ze skalą 3 — × 1,5),
// ziarno martwe — wielkość 0 (trójkąty zdegenerowane). Dane instancji: `InstancedInterleavedBuffer` podany do węzła wprost
// (pułapka 42 reguły webgpu-tsl), 4 × vec4 na ziarno, wysyłka jednym zakresem zmienionych wierszy na klatkę.
// MATERIAŁ: `MeshStandardNodeMaterial` sceny dema (słońce z cieniem, wypełnienie, otoczenie — ziarna świecą tym samym
// światłem co okręty), płaskie ściany (`flatShading`), barwa jak w hucie: trzy odcienie rudy po 8 poziomach odcienia,
// rozrzut jasności z bitów cech, żyłka — własna barwa i mniejsza szorstkość. Paleta rudy w uniformach (zmiana rudy =
// wartości, bez nowego pipeline'u). Cienia nie rzuca (tysiące małych brył — mapa cienia bez zysku), cień przyjmuje.
// Siatka wisi w grupie okrętu 1 z przesunięciem ramy obrazu (`ustawRame` — jak iskry), pozycje w świecie dema.
// W scenie od startu (instanceCount ≥ 1 — rozgrzewka strony kompiluje pipeline przed odsłonięciem).
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, clamp, cos, cross, dot, float, floor, fract, instancedBufferAttribute, length, max, min, mix, mod,
  sin, step, uniform, varyingProperty, vec3, vec4
} from 'three/tsl';
import { GRAIN_DRAW_R, TRAIT_BIG, TRAIT_SCALES, oreOf } from '../../ring-dzielnice/huta/ruda/rudy.js';
import { ZIARNO_FLOAT } from './ruda.js';
import { geometriaBryly } from './bryla.js';

/** Obrót wektora v wokół osi (wektor oś × kąt `w`, kąt = |w| · t) — Rodrigues (węzły TSL, wklejane). */
function obrot(w, t, v) {
  const l = length(w);
  const os = w.div(max(l, 1e-5));
  const kat = l.mul(t);
  const c = cos(kat), s = sin(kat);
  return v.mul(c).add(cross(os, v).mul(s)).add(os.mul(dot(os, v)).mul(c.oneMinus()));
}

/** Nastawy obrazu ziaren. */
export const NASTAWY_OBRAZU_RUDY = Object.freeze({
  jasnosc: 1.0,          // mnożnik albedo palety huty (paleta huty jest rozjaśniona pod jej oświetlenie bez PBR)
  wielkosc: 1.5,         // mnożnik wielkości bryłki względem huty (okręt w kadrze dema jest ~4× mniejszy niż ładownia
                         //   w kadrze huty — ziarno 1:1 to z ukosu 40° piksel albo dwa)
  szorstkosc: 0.88, szorstkoscZylki: 0.42, metal: 0.04, metalZylki: 0.35,
});

export class ZiarnaObraz {
  /**
   * @param {{ pula: import('./ruda.js').PulaZiaren, ruda?: number|string, nastawy?: object }} o
   */
  constructor({ pula, ruda = 0, nastawy = NASTAWY_OBRAZU_RUDY }) {
    this.pula = pula;
    this.N = nastawy;
    const buf = new THREE.InstancedInterleavedBuffer(pula.dane, ZIARNO_FLOAT, 1);
    this._r = { start: 0, count: 0 };
    buf.clearUpdateRanges = () => {};
    this.bufor = buf;
    this._z = [0, 0];
    this.uCzas = uniform(0);
    this.uShade0 = uniform(new THREE.Vector3(0, 0, 0));
    this.uShade1 = uniform(new THREE.Vector3(0, 0, 0));
    this.uShade2 = uniform(new THREE.Vector3(0, 0, 0));
    this.uVein = uniform(new THREE.Vector3(0, 0, 0));
    this.uRuda = uniform(new THREE.Vector4(1, 1, 0, 0));      // (grainScale, jasność, połysk żyłki, 0)
    this.ustawRude(ruda);
    const geo = geometriaBryly();
    this.material = utworzMaterialRudy(buf, this);
    const m = new THREE.Mesh(geo, this.material);
    m.name = 'ruda ładunku';
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = true;
    this.siatka = m;
    this.trojkatyBryly = geo.userData.wierzcholki / 3;
    /** Rozgrzewka strony: partia widoczna także bez ziaren (pipeline kompiluje się pod kurtyną); potem — tylko z ziarnami. */
    this.zawszeWidoczna = true;
  }
  /** Ruda z tabeli huty (indeks albo id): paleta i wielkość ziarna — same wartości uniformów. */
  ustawRude(ruda) {
    const o = oreOf(ruda);
    this.ruda = o;
    const sh = o.shades, j = this.N.jasnosc;
    this.uShade0.value.set(sh[0][0] * j, sh[0][1] * j, sh[0][2] * j);
    this.uShade1.value.set(sh[1][0] * j, sh[1][1] * j, sh[1][2] * j);
    this.uShade2.value.set(sh[2][0] * j, sh[2][1] * j, sh[2][2] * j);
    this.uVein.value.set(o.vein[0] * j, o.vein[1] * j, o.vein[2] * j);
    this.uRuda.value.set(o.grainScale, j, o.sheen, 0);
    return o;
  }
  /** Przesunięcie i obrót ramy obrazu (świat dema → rama: c, s, tx, ty) — jak iskry. */
  ustawRame(r) {
    this.siatka.position.set(r.tx, r.ty, 0);
    this.siatka.rotation.z = Math.atan2(r.s, r.c);
  }
  /** Zegar obrazu, liczba instancji i wysyłka zakresu zmienionych wierszy (bez alokacji). */
  aktualizuj(czas) {
    this.uCzas.value = czas;
    const p = this.pula;
    this.siatka.geometry.instanceCount = Math.max(1, p.uzyte);
    this.siatka.visible = this.zawszeWidoczna || p.zywe > 0;       // pusta pula — bez rysunku
    const z = p.zakres(this._z);
    if (!z) return;
    const F = ZIARNO_FLOAT;
    this._r.start = z[0] * F; this._r.count = z[1] * F;
    const R = this.bufor.updateRanges;
    R.length = 0; R.push(this._r);
    this.bufor.needsUpdate = true;
  }
  /** Trójkąty rysowane w tej klatce (ziarna żywe × trójkąty bryłki). */
  trojkaty() { return this.pula.zywe * this.trojkatyBryly; }
  zwolnij() {
    this.siatka.parent?.remove(this.siatka);
    this.siatka.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Materiał ziaren (graf raz): pozycja z wiersza puli (tor, obrót, wielkość z cech), barwa z palety rudy, płaskie ściany.
 */
export function utworzMaterialRudy(buf, U) {
  const A = instancedBufferAttribute(buf, 'vec4', ZIARNO_FLOAT, 0);
  const B = instancedBufferAttribute(buf, 'vec4', ZIARNO_FLOAT, 4);
  const C = instancedBufferAttribute(buf, 'vec4', ZIARNO_FLOAT, 8);
  const D = instancedBufferAttribute(buf, 'vec4', ZIARNO_FLOAT, 12);
  const vKol = varyingProperty('vec3', 'v_rudaKolor');
  const vZyl = varyingProperty('float', 'v_rudaZylka');
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'statki3d/ruda-ladunku';
  m.flatShading = true;
  m.side = THREE.FrontSide;
  m.fog = false;
  m.map = null; m.alphaMap = null;
  const SCALE0 = TRAIT_SCALES[0], SCALE_STEP = (TRAIT_SCALES[3] - TRAIT_SCALES[0]) / 3, BIG_K = TRAIT_BIG / TRAIT_SCALES[3] - 1;
  m.positionNode = Fn(() => {
    const a = vec4(A).toVar(), b = vec4(B).toVar(), c = vec4(C).toVar(), d = vec4(D).toVar();
    const tt = float(max(U.uCzas.sub(a.w), 0.0)).toVar();
    // cechy: odcień 0…7, krój 0…3, skala 0…3, żyłka (bajt jak w hucie — `rudy.js`, TRAIT)
    const tr = float(floor(b.w.add(0.5))).toVar();
    const hue = float(mod(tr, 8.0)).toVar();
    const shape = float(mod(floor(tr.div(8.0)), 4.0)).toVar();
    const scale = float(mod(floor(tr.div(32.0)), 4.0)).toVar();
    const vein = float(step(127.5, tr)).toVar();
    // krój: wagi 0 / 1 z odległości od numeru kroju
    const wk = (k) => float(1.0).sub(min(abs(shape.sub(k)), 1.0));
    const lp = vec3(attribute('position', 'vec3').mul(wk(0.0)).add(attribute('aP1', 'vec3').mul(wk(1.0)))
      .add(attribute('aP2', 'vec3').mul(wk(2.0))).add(attribute('aP3', 'vec3').mul(wk(3.0)))).toVar();
    const big = float(step(2.5, scale).mul(step(2.5, shape))).toVar();
    const r = float(U.uRuda.x.mul(GRAIN_DRAW_R * NASTAWY_OBRAZU_RUDY.wielkosc).mul(scale.mul(SCALE_STEP).add(SCALE0)).mul(big.mul(BIG_K).add(1.0)).mul(d.w)).toVar();
    const o0 = vec3(obrot(d.xyz, float(1.0), lp)).toVar();
    const o1 = vec3(obrot(c.xyz, tt, o0)).toVar();
    // barwa: trzy odcienie po 8 poziomach, rozrzut jasności z bitów cech, żyłka
    const t = float(hue.div(7.0)).toVar();
    const base = vec3(mix(mix(U.uShade0, U.uShade1, clamp(t.mul(2.0), 0.0, 1.0)), U.uShade2, clamp(t.mul(2.0).sub(1.0), 0.0, 1.0))).toVar();
    const jit = float(fract(shape.mul(0.37).add(scale.mul(0.61)).add(hue.mul(0.23))).mul(0.34).add(0.8)).toVar();
    vKol.assign(mix(base.mul(jit), U.uVein, vein.mul(0.36)));
    vZyl.assign(vein);
    return a.xyz.add(b.xyz.mul(tt)).add(o1.mul(r));
  })();
  m.colorNode = vec4(vKol, 1.0);
  m.roughnessNode = mix(float(NASTAWY_OBRAZU_RUDY.szorstkosc), float(NASTAWY_OBRAZU_RUDY.szorstkoscZylki), vZyl);
  m.metalnessNode = mix(float(NASTAWY_OBRAZU_RUDY.metal), float(NASTAWY_OBRAZU_RUDY.metalZylki), vZyl.mul(U.uRuda.z));
  return m;
}
