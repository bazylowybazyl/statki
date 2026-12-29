// ============================================================
// ŚWIATŁA OKRĘTÓW — MASKA LAMPY W SIATCE ŚWIATEŁ (plama na powierzchni i cień).
//
// Siatka (`src/3d/fx/lightGrid.js`) zna światło dookólne i stożek z miękkim brzegiem. Dokładny rozkład (gorący środek, ostry koniec
// wiązki, wiązka spłaszczona), ściana, za którą światła nie ma, i cień okrętów siedzą w MASCE: siatka woła `grid.shadows.visibility(numer, P)`
// i mnoży światło przez wynik. Numery 1…24 to dalej mapy cienia skał pasa (`asteroids/spotShadows.js`), lampy okrętów mają numer
// `NR_MASKI` + wiersz. Dzięki temu dym, gaz, pył, ring i kadłuby dostają reflektory z cieniem bez zmian w swoich plikach.
//
// AGENT: maska musi stać w siatce PRZED budową pierwszego materiału i kernela, który ją czyta. W grze zakłada ją pas asteroid
// (`asteroidBelt.js`, `podlaczMapySkal`), bo to pierwszy kod gry dotykający siatki. Strona bez pasa: `ObrazSwiatel.start`.
//
// Wiersz (7 × vec4), L = szkło w układzie siatki, d = P − L:
//   w0 = (b/TB, Lx)   w1 = (c/TG, Ly)   w2 = (a, Lz)      a — oś, c — „góra”, b = a × c
//   w3 = (x, y, bok kafla cienia [teksele]; bok 0 — bez mapy, 0)
//   w4 = (−1/(2·SIGMA²), RDZEN, 1/R, I/E0)
//   w5 = (N, N·L + ND + zapas): ściana, widać tam, gdzie wynik ≥ 0
//   w6 = (p, p/zb, 0, 0): półcień; jego szerokość w kaflu to p·(1/zb − 1/z), zb — odległość zasłaniającej bryły
// Różnica P − L liczy się PRZED iloczynami, więc 2000 km nad płaszczyzną (z siatki jest bezwzględne) plama nie traci ostrości.
// ============================================================
import * as THREE from 'three/webgpu';
import { If, Loop, clamp, cos, dot, float, floor, int, ivec2, max, min, mix, sin, sqrt, step, storage, textureLoad, vec2, vec3, vec4 } from 'three/tsl';
import { profilTSL, wykladnikProfilu } from './profil.js';
import { POLE, RODZAJ } from './styk.js';

/** Pierwszy numer mapy należący do lamp okrętów (niżej: mapy skał pasa). */
export const NR_MASKI = 64;
export const MASEK = 384, VEC4_MASKI = 7;
/** Miękki sufit oświetlenia [jednostki siatki]: plama tuż przy lampie nie robi się biała. */
export const SUFIT_PLAMY = 12;
/** To samo dla małych lamp przy blasze: miejsce tuż obok lampy ma być jasne, a nie białe. */
export const SUFIT_LAMPEK = 2.6;
/** Atlas map cienia [teksele]. Boki są stałymi także w shaderze (cel do pierwszego rysunku ma 1 × 1). */
export const ATLAS_W = 2048, ATLAS_H = 1024;
/** Zapis mapy: `SKALA_MAPY` / odległość wzdłuż osi, tło 0. Zapas porównania: ułamek i jednostki. */
export const SKALA_MAPY = 100, ZAPAS_WZGL = 0.0025, ZAPAS_J = 2;
/**
 * Półcień: lampa ma swoją wielkość, więc brzeg cienia mięknie z odległością od zasłaniającej bryły. `POLCIEN` — ile razy szersze niż samo
 * szkło jest to, co świeci (szkło z odbłyśnikiem), w snopie dwa razy tyle; szerokość ma sufit na powierzchni [teksele] i w snopie [ułamek połowy kafla].
 */
export const POLCIEN = 1.2, POLCIEN_MAX = 3, POLCIEN_SNOPU = 0.05;
const KAT_ZLOTY = 2.39996, PROB_POLCIENIA = 8;
/** Ściana sama ma być oświetlona. */
const ZAPAS_SCIANY = 8;

/** Zmienna o jawnym typie przypisana w miejscu (pułapki 39 i 40). */
export const zmienna = (typ, w) => { const v = typ(0).toVar(); v.assign(w); return v; };

/** Próba `i` z `ile` w kole o promieniu 1: równo po powierzchni, bez kratki. */
const spirala = (i, ile) => { const a = i.mul(KAT_ZLOTY); return vec2(cos(a), sin(a)).mul(sqrt(i.add(0.5).div(ile))); };

export class MaskiLamp {
  constructor() {
    /** Atlas map cienia skał pasa (`ShadowAtlas`) albo null. */
    this.skaly = null;
    this.dane = new THREE.StorageBufferAttribute(new Float32Array(MASEK * VEC4_MASKI * 4), 4);
    this.dane.name = 'swiatlaOkretow: maski';
    this.zakres = { start: 0, count: this.dane.array.length };
    this.dane.updateRanges.push(this.zakres);
    this.dane.clearUpdateRanges = () => {};
    this.wezel = storage(this.dane, 'vec4', MASEK * VEC4_MASKI).toReadOnly().setName('swiatlaOkretowMaski');
    this.atlas = new THREE.RenderTarget(1, 1, {
      type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, stencilBuffer: false,
      generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter
    });
    this.atlas.texture.colorSpace = THREE.NoColorSpace;
    this.atlas.texture.name = 'swiatlaOkretow: mapy cienia';
    this.n = 0;
  }

  zacznij() { this.n = 0; }

  /**
   * Wiersz lampy z rekordu `o` listy `D` (SCENA, double). `P` = { ox, oy — początek siatki, moc — mnożnik plamy }, `kafle` — trójki
   * (x, y, bok) i `k` — numer kafla albo −1; `zaslony[i]` — odległość bryły, która rzuca cień (półcień; bez tego brzeg jest ostry).
   * Zwraca numer wiersza albo −1 (pełno).
   */
  zapisz(D, o, P, kafle, k, zaslony = null, w = 0) {
    if (this.n >= MASEK) return -1;
    const nr = this.n++, A = this.dane.array, i = nr * VEC4_MASKI * 4;
    const x = D[o + POLE.X], y = D[o + POLE.Y], z = D[o + POLE.Z];
    const ax = D[o + POLE.AX], ay = D[o + POLE.AY], az = D[o + POLE.AZ], gx = D[o + POLE.GX], gy = D[o + POLE.GY], gz = D[o + POLE.GZ];
    const tb = 1 / D[o + POLE.TB], tg = 1 / D[o + POLE.TG];
    A[i] = (ay * gz - az * gy) * tb; A[i + 1] = (az * gx - ax * gz) * tb; A[i + 2] = (ax * gy - ay * gx) * tb; A[i + 3] = x - P.ox;
    A[i + 4] = gx * tg; A[i + 5] = gy * tg; A[i + 6] = gz * tg; A[i + 7] = y - P.oy;
    A[i + 8] = ax; A[i + 9] = ay; A[i + 10] = az; A[i + 11] = z;
    if (k >= 0) { A[i + 12] = kafle[k * 3]; A[i + 13] = kafle[k * 3 + 1]; A[i + 14] = kafle[k * 3 + 2]; } else { A[i + 12] = 0; A[i + 13] = 0; A[i + 14] = 0; }
    A[i + 15] = 0;
    const p = k >= 0 && zaslony !== null && zaslony[w] > 0 ? POLCIEN * D[o + POLE.SZKLO] * tb : 0;
    A[i + 24] = p; A[i + 25] = p > 0 ? p / zaslony[w] : 0; A[i + 26] = A[i + 27] = 0;
    const sufit = D[o + POLE.SUFIT] || (D[o + POLE.RODZAJ] === RODZAJ.PODSWIETLENIE ? SUFIT_LAMPEK : SUFIT_PLAMY);
    A[i + 16] = wykladnikProfilu(D[o + POLE.SIGMA]); A[i + 17] = D[o + POLE.RDZEN]; A[i + 18] = 1 / D[o + POLE.R]; A[i + 19] = D[o + POLE.I] * P.moc / sufit;
    const nx = D[o + POLE.NX], ny = D[o + POLE.NY], nz = D[o + POLE.NZ];
    A[i + 20] = nx; A[i + 21] = ny; A[i + 22] = nz; A[i + 23] = nx * x + ny * y + nz * z + D[o + POLE.ND] + ZAPAS_SCIANY;
    return nr;
  }

  koniec() {
    if (!this.n) return;
    this.zakres.count = this.n * VEC4_MASKI * 4;
    this.dane.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------------------- TSL
  /** Cień z mapy: `kafel` = w3, `n` = położenie w kaflu −1…1 (oś y w górę), `z` — odległość wzdłuż osi. 0…1, brzeg na jeden teksel. */
  _zMapy(kafel, n, z) {
    const bok = kafel.z, od = kafel.xy, doo = od.add(bok).sub(1);
    const p = zmienna(vec2, od.add(vec2(n.x.mul(0.5).add(0.5), float(0.5).sub(n.y.mul(0.5))).mul(bok)).sub(0.5));
    const c = zmienna(vec2, floor(p)), f = zmienna(vec2, p.sub(c));
    const prog = zmienna(float, float(SKALA_MAPY).div(max(z.mul(1 - ZAPAS_WZGL).sub(ZAPAS_J), 0.5)));
    const t = (x, y) => step(textureLoad(this.atlas.texture, ivec2(clamp(c.add(vec2(x, y)), od, doo))).x, prog);
    return mix(mix(t(0, 0), t(1, 0), f.x), mix(t(0, 1), t(1, 1), f.x), f.y);
  }

  /** To samo z półcieniem `p` = w6. Najpierw pięć miejsc: dopiero tam, gdzie widać brzeg, liczy się pełne okno (osiem prób na spirali). */
  _zMapyMiekko(kafel, n, z, p) {
    const v = zmienna(float, this._zMapy(kafel, n, z)), r = zmienna(float, clamp(p.y.sub(p.x.div(z)), 0, float(2 * POLCIEN_MAX).div(kafel.z)));
    If(r.mul(kafel.z).greaterThan(1.2), () => {
      const s = zmienna(float, v.add(this._zMapy(kafel, n.add(vec2(r, r)), z)).add(this._zMapy(kafel, n.add(vec2(r.negate(), r)), z)).add(this._zMapy(kafel, n.sub(vec2(r, r)), z)).add(this._zMapy(kafel, n.add(vec2(r, r.negate())), z)));
      If(s.greaterThan(0.001).and(s.lessThan(4.999)), () => {
        const suma = float(0).toVar();
        Loop({ start: int(0), end: int(PROB_POLCIENIA), type: 'int', condition: '<', name: 'proba' }, ({ proba }) => {
          suma.addAssign(this._zMapy(kafel, zmienna(vec2, n.add(spirala(float(proba), PROB_POLCIENIA).mul(r))), z));
        });
        v.assign(suma.div(PROB_POLCIENIA));
      });
    });
    return v;
  }

  /**
   * Sam cień lampy z wiersza `nr` (węzeł int) w punkcie odległym od szkła o `d`: snop liczy rozkład sam. `los` (0…15) — miejsce próby
   * w półcieniu: sąsiednie teksele i kolejne próbki snopu biorą różne, a nakładka składa z nich miękki brzeg.
   */
  cienOd(nr, d, los = null) {
    const M = this.wezel, i = zmienna(int, nr.mul(VEC4_MASKI)), v = float(1).toVar();
    const kafel = zmienna(vec4, M.element(i.add(3))), z = zmienna(float, dot(M.element(i.add(2)).xyz, d));
    If(kafel.z.greaterThan(0.5).and(z.greaterThan(0.01)), () => {
      const n = zmienna(vec2, vec2(dot(M.element(i).xyz, d), dot(M.element(i.add(1)).xyz, d)).div(z));
      if (los !== null) {
        const p = zmienna(vec4, M.element(i.add(6)));
        n.addAssign(spirala(los, 16).mul(clamp(p.y.sub(p.x.div(z)).mul(2), 0, POLCIEN_SNOPU)));
      }
      v.assign(this._zMapy(kafel, n, z));
    });
    return v;
  }

  /** Kontrakt siatki: mnożnik światła o numerze mapy `s` w punkcie P (układ LOKALNY siatki). */
  visibility(s, P) {
    const v = float(1).toVar(), M = this.wezel;
    const lampa = If(s.greaterThan(NR_MASKI - 0.5), () => {
      const i = zmienna(int, int(s.sub(NR_MASKI - 0.5)).mul(VEC4_MASKI));
      const w0 = zmienna(vec4, M.element(i)), w1 = zmienna(vec4, M.element(i.add(1))), w2 = zmienna(vec4, M.element(i.add(2)));
      const d = zmienna(vec3, P.sub(vec3(w0.w, w1.w, w2.w))), z = zmienna(float, dot(w2.xyz, d));
      v.assign(0);
      If(z.greaterThan(0.01), () => {
        const n = zmienna(vec2, vec2(dot(w0.xyz, d), dot(w1.xyz, d)).div(z)), q = zmienna(float, dot(n, n));
        const w5 = zmienna(vec4, M.element(i.add(5)));
        If(q.lessThan(1).and(dot(w5.xyz, d).add(w5.w).greaterThanEqual(0)), () => {
          const w4 = zmienna(vec4, M.element(i.add(4))), kafel = zmienna(vec4, M.element(i.add(3)));
          const p = zmienna(float, profilTSL(q, w4.x, w4.y));
          If(kafel.z.greaterThan(0.5).and(p.greaterThan(0.002)), () => { p.mulAssign(this._zMapyMiekko(kafel, n, z, zmienna(vec4, M.element(i.add(6))))); });
          const x = zmienna(float, min(z.mul(w4.z), 1)), x2 = zmienna(float, x.mul(x)), okno = float(1).sub(x2);
          v.assign(p.div(w4.w.mul(p).mul(okno.mul(okno)).div(x2.mul(4).add(1)).add(1)));
        });
      });
    });
    if (this.skaly) lampa.Else(() => { v.assign(this.skaly.visibility(s, P)); });
    return v;
  }

  /** Lustro CPU `visibility` bez mapy cienia (testy, dobór mocy). */
  widacCpu(nr, px, py, pz) {
    const A = this.dane.array, i = nr * VEC4_MASKI * 4, dx = px - A[i + 3], dy = py - A[i + 7], dz = pz - A[i + 11];
    const w = (k) => A[i + k] * dx + A[i + k + 1] * dy + A[i + k + 2] * dz, z = w(8);
    if (!(z > 0.01) || w(20) + A[i + 23] < 0) return 0;
    const nx = w(0) / z, ny = w(4) / z, q = nx * nx + ny * ny;
    if (!(q < 1)) return 0;
    const p = (1 - q) * (1 - q) * (A[i + 17] * Math.exp(q * A[i + 16]) + 1 - A[i + 17]), x = Math.min(1, z * A[i + 18]), okno = 1 - x * x;
    return p / (1 + A[i + 19] * p * okno * okno / (1 + 4 * x * x));
  }

  pamiec() { return this.dane.array.byteLength + this.atlas.width * this.atlas.height * 2; }
}

const NA_SIATKE = new WeakMap();
/** Maska siatki: jedna na siatkę, od razu wpięta w `grid.shadows`. Mapy skał, które już tam stały, zostają pod swoimi numerami. */
export function maskiSiatki(grid) {
  let m = NA_SIATKE.get(grid);
  if (!m) {
    NA_SIATKE.set(grid, m = new MaskiLamp());
    if (grid.shadows) m.skaly = grid.shadows;
  }
  grid.shadows = m;
  return m;
}
/** Pas asteroid: jego atlas cieni skał pod numerami 1…24, lampy okrętów wyżej. Zamiast `grid.shadows = atlas`. */
export function podlaczMapySkal(grid, atlas) {
  const m = maskiSiatki(grid);
  m.skaly = atlas;
  return m;
}
