// Generator statków 3D — obraz BRYŁY 3D (pionowy okręt, scena `pion`; `fizyka/bryla.js`).
//
// Bryła rysuje się z TEJ SAMEJ geometrii co okręt płaski (atrybuty i indeks wspólne z `OkretObraz` — bez drugiej kopii na
// GPU), materiałami z węzłami żywych zniszczeń w 3D (`utworzMaterialyBryly`, osobne grafy budowane raz). Wierzchołek
// należy do komórki KRATOWNICY 3D pod środkiem swojego kawałka (`aKawalek`), więc kawałek zwija się, zostaje albo leci w
// całości; geometria idzie za trójliniowym polem wgnieceń, a siatka — za pozą swojego ciała w 3D (kwaternion +
// przesunięcie, macierz = rama obrazu × poza ciała).
//
// WRAKI: kopie siatek w slotach (jak `OkretObraz`), zakres rysowania = kolumny ix kratownicy (oś długości modelu, czyli
// po obrocie w pion oś Z świata — górna i dolna połowa po przebiciu to rozłączne zakresy kolumn). Kotwica wierzchołka
// bierze kolumnę z płaskiego przypięcia trójkąta (`aKomorka` — po niej są posortowane trójkąty), więc zakres jest
// dokładny, bez zapasu. Trójkąty spoza ciała w zakresie zwija shader.
// ODŁAMKI: jedna kopia na siatkę, macierz = rama (kawałki liczą się w świecie dema), zakres = kolumny świeżo martwych.
// Rozbiór warstw nie dotyczy bryły (warstwy stoją w zerze).
import * as THREE from 'three/webgpu';
import { OkretObraz, WRAKI_MAX, geometriaZ, kolejnoscWarstwy } from './okret.js';
import { NASTAWY_ZYWE, WIERSZE } from './materialy.js';

const CIALO_BRAK = 9999;
const ZYCIE_ODLAMKOW = NASTAWY_ZYWE.zycieMax + 0.1;
/** Zapas zakresu kolumn kopii [kolumny ix] — 0: kolumna kotwicy = kolumna sortowania trójkątów. */
const ZAPAS_KOLUMN = 0;

/**
 * Stan bryły → bufor shadera (`utworzMaterialyBryly`: 4 wiersze vec4 na komórkę). Bez alokacji.
 * @param {object} st  StanBryly (`fizyka/bryla.js`)
 * @param {Float32Array} out
 */
export function zapiszKomorki3(st, out) {
  const N = st.N, kod = st.cialo, prz = st.przesun, ost = st.przesunOst, sm = st.smierc, sp = st.smiercPoza;
  for (let k = 0; k < N; k++) {
    const o = k * 16, c = kod[k];
    out[o] = c;
    if (c >= 0) { out[o + 1] = prz[k * 3]; out[o + 2] = prz[k * 3 + 1]; out[o + 3] = prz[k * 3 + 2]; }
    else { out[o + 1] = ost[k * 3]; out[o + 2] = ost[k * 3 + 1]; out[o + 3] = ost[k * 3 + 2]; }
    out[o + 4] = sm[k * 4]; out[o + 5] = sm[k * 4 + 1]; out[o + 6] = sm[k * 4 + 2]; out[o + 7] = sm[k * 4 + 3];
    out[o + 8] = sp[k * 8]; out[o + 9] = sp[k * 8 + 1]; out[o + 10] = sp[k * 8 + 2]; out[o + 11] = sp[k * 8 + 3];
    out[o + 12] = sp[k * 8 + 4]; out[o + 13] = sp[k * 8 + 5]; out[o + 14] = sp[k * 8 + 6]; out[o + 15] = 0;
  }
}

export class BrylaObraz extends OkretObraz {
  /**
   * @param {{ materialy: object, materialyBryly: ReturnType<import('./materialy.js').utworzMaterialyBryly>, warstwy?: readonly string[], nazwa?: string }} o
   */
  constructor({ materialy, materialyBryly, warstwy, nazwa = 'bryła' }) {
    super({ materialy, warstwy, baza: 0, nazwa });
    this.m3 = materialyBryly;
    this._pudlo3 = new Float32Array(64 * 6);   // pudło komórek ciała w układzie modelu (x0, y0, z0, x1, y1, z1)
    this._ramaJ = { c: 1, s: 0, tx: 0, ty: 0 };
  }

  /** Siatki z geometrii okrętu `wzor` (wspólne atrybuty i indeks) z materiałami bryły; kopie wraków i odłamków. */
  zbudujZ(wzor) {
    this.zwolnijSiatki();
    this._siatka = wzor._siatka ? { ...wzor._siatka } : null;
    this._wspolna = true;
    for (const w of wzor.siatki) {
      const rodzaj = w.userData.s3d && w.userData.s3d.rodzaj;
      const mat = this.m3.rodzaje[rodzaj] || this.m3.rodzaje.metal;
      const s = new THREE.Mesh(geometriaZ(w.geometry), mat);
      s.name = `${this.nazwa}:${w.name.replace(/^[^:]*:/, '')}`;
      s.userData = { ...w.userData, s3dBaza: 0, s3dCialo: 0 };
      s.castShadow = true; s.receiveShadow = true; s.frustumCulled = false; s.matrixAutoUpdate = false;
      s.renderOrder = kolejnoscWarstwy(w.userData.warstwa);   // wnętrze po powłoce (okret.js, KOLEJNOSC_WNETRZA)
      this.warstwy[w.userData.warstwa].add(s);
      this.siatki.push(s);
    }
    this.bounds = { min: wzor.bounds.min.slice(), max: wzor.bounds.max.slice() };
    this.wysokosc = wzor.wysokosc;
    this._stat = { ...wzor._stat, warstwy: { ...wzor._stat.warstwy }, uwagi: [] };
    this._utworzKopie();
    for (const w of this.nazwyWarstw) { this.warstwy[w].visible = wzor.warstwy[w].visible; this.warstwy[w].position.z = 0; }
    this.rozbior = 0;
    this.grupa.updateMatrixWorld(true);
    return this.statystyki();
  }

  /** Bryła nie ma rozbioru warstw. */
  _zastosujRozbior() { for (const w of this.nazwyWarstw) this.warstwy[w].position.z = 0; }

  /**
   * Stan fizyki bryły → obraz (wołać po `stan()`): wiersze komórek do bufora shadera; przy nowej mapie komórek — sloty
   * wraków, zakresy kolumn, widoczność kopii; potem pozy.
   */
  ustawStan(st, rama = this._rama, pozy = this._pozy) {
    this._pozy = pozy || null;
    if (st !== this._stanZrodlo) { this._stanZrodlo = st; this._wersja = undefined; this._sloty.fill(0); }
    this._skala = 1;
    const sk = this.m3.stanKomorek;
    if (st.N * WIERSZE * 4 > sk.tablica.length) throw new Error(`BrylaObraz: ${st.N} komórek nie mieści się w buforze stanu`);
    zapiszKomorki3(st, sk.tablica);
    sk.atrybut.needsUpdate = true;
    if (st.wersja !== this._wersja) {
      this._wersja = st.wersja;
      this._przydzielSloty(st, st.N);
      this._zakresyCial(st, st.N);
      for (const kopia of this.kopie) {
        const k = this._sloty[kopia.userData.slot];
        kopia.userData.s3dCialo = k > 0 ? k : CIALO_BRAK;
        const ma = k > 0 && k < st.liczbaCial && st.ciala[k].zywe > 0 && this._ixMin[k] >= 0;
        kopia.visible = ma && this._zakres(kopia, k);
      }
      for (const s of this.siatki) s.visible = this._zakres(s, 0);
    }
    this.ustawPozy(rama, this._czas, this._pozy);
    return true;
  }

  /** Źródło póz: pozy obrazu (`fizyka/gladko.js`, gdy obejmują wszystkie ciała stanu) albo stan. */
  _zrodloPoz(st) {
    const p = this._pozy;
    return p && p.liczbaCial >= st.liczbaCial ? p : st;
  }

  /** Zakres rysowania = kolumny ciała k ± zapas (bez sortowania — cała siatka). */
  _zakres(m, k) {
    if (k < 0 || k >= this._ixMin.length || this._ixMin[k] < 0) return false;
    return this._zakresKolumn(m, this._ixMin[k] - ZAPAS_KOLUMN, this._ixMax[k] + ZAPAS_KOLUMN);
  }

  /** Kolumny ix i pudło komórek (układ modelu) każdego ciała. */
  _zakresyCial(st, N) {
    const L = st.liczbaCial;
    if (this._ixMin.length < L) {
      const n = Math.max(64, L * 2);
      this._ixMin = new Int16Array(n); this._ixMax = new Int16Array(n);
    }
    if (this._pudlo3.length < L * 6) this._pudlo3 = new Float32Array(Math.max(64, L * 2) * 6);
    this._ixMin.fill(-1, 0, L); this._ixMax.fill(-1, 0, L);
    const P = this._pudlo3;
    for (let k = 0; k < L; k++) { P[k * 6] = P[k * 6 + 1] = P[k * 6 + 2] = Infinity; P[k * 6 + 3] = P[k * 6 + 4] = P[k * 6 + 5] = -Infinity; }
    const nx = st.nx, nxy = st.nx * st.ny, cs = st.cs;
    for (let c = 0; c < N; c++) {
      const k = st.cialo[c];
      if (k < 0 || k >= L) continue;
      const iz = Math.floor(c / nxy), r = c - iz * nxy, iy = Math.floor(r / nx), ix = r - iy * nx;
      if (this._ixMin[k] < 0 || ix < this._ixMin[k]) this._ixMin[k] = ix;
      if (ix > this._ixMax[k]) this._ixMax[k] = ix;
      const x = st.X0 + ix * cs, y = st.Y0 + iy * cs, z = st.Z0 + iz * cs, o = k * 6;
      if (x < P[o]) P[o] = x; if (y < P[o + 1]) P[o + 1] = y; if (z < P[o + 2]) P[o + 2] = z;
      if (x + cs > P[o + 3]) P[o + 3] = x + cs; if (y + cs > P[o + 4]) P[o + 4] = y + cs; if (z + cs > P[o + 5]) P[o + 5] = z + cs;
    }
  }

  /** Pozy siatek w ramie obrazu (co klatkę) i zakres kopii odłamków przy zegarze `czas` [s]. Bez alokacji. */
  ustawPozy(rama, czas = this._czas, pozy) {
    this._rama = rama || null;
    this._czas = czas;
    if (pozy !== undefined) this._pozy = pozy || null;
    const st = this._stanZrodlo;
    if (!st) return false;
    const sp = this._zrodloPoz(st);
    const R = rama || this._ramaJ;
    let zmiana = false;
    const zyje0 = st.liczbaCial > 0 && st.ciala[0].zywe > 0;
    for (const s of this.siatki) {
      if (!zyje0) { if (s.visible) { s.visible = false; zmiana = true; } continue; }
      if (this._macierz3(s, sp.ciala[0], R)) zmiana = true;
    }
    let wraki = 0;
    for (const kopia of this.kopie) {
      if (!kopia.visible) continue;
      const k = kopia.userData.s3dCialo;
      if (!(k < st.liczbaCial) || !st.ciala[k].zywe) { kopia.visible = false; continue; }
      if (this._macierz3(kopia, sp.ciala[k], R)) zmiana = true;
      wraki++;
    }
    this._wrakiWidoczne = wraki;
    // odłamki: komórki martwe od mniej niż życia kawałka → kolumny; macierz = rama
    const N = st.N, nx = st.nx, nxy = st.nx * st.ny, sm = st.smierc;
    let ix0 = 1 << 30, ix1 = -1;
    for (let k = 0; k < N; k++) {
      if (st.cialo[k] !== -1) continue;
      const t = czas - sm[k * 4];
      if (!(t >= -1e-3 && t < ZYCIE_ODLAMKOW)) continue;
      const ix = (k % nxy) % nx;
      if (ix < ix0) ix0 = ix;
      if (ix > ix1) ix1 = ix;
    }
    const p = this._poza;
    p.c = R.c; p.s = R.s; p.tx = R.tx; p.ty = R.ty;
    for (const odl of this.odlamki) {
      const byla = odl.visible;
      odl.visible = ix1 >= 0 && this._zakresKolumn(odl, ix0 - ZAPAS_KOLUMN, ix1 + ZAPAS_KOLUMN);
      if (odl.visible !== byla) zmiana = true;
      if (odl.visible) { this._macierz(odl, p, 0); zmiana = true; }
    }
    return zmiana;
  }

  /**
   * Macierz siatki = rama (obrót wokół Z + przesunięcie XY) × poza ciała (świat ← model: `r.m` wierszami, `r.t`).
   * Zwraca true, gdy się zmieniła.
   */
  _macierz3(m, r, R) {
    const M = r.m, c = R.c, s = R.s;
    const l00 = c * M[0] - s * M[3], l01 = c * M[1] - s * M[4], l02 = c * M[2] - s * M[5];
    const l10 = s * M[0] + c * M[3], l11 = s * M[1] + c * M[4], l12 = s * M[2] + c * M[5];
    const tx = c * r.tx - s * r.ty + R.tx, ty = s * r.tx + c * r.ty + R.ty, tz = r.tz;
    const e = m.matrix.elements;
    if (e[0] === l00 && e[1] === l10 && e[2] === M[6] && e[4] === l01 && e[5] === l11 && e[6] === M[7] &&
      e[8] === l02 && e[9] === l12 && e[10] === M[8] && e[12] === tx && e[13] === ty && e[14] === tz) return false;
    e[0] = l00; e[1] = l10; e[2] = M[6]; e[3] = 0;
    e[4] = l01; e[5] = l11; e[6] = M[7]; e[7] = 0;
    e[8] = l02; e[9] = l12; e[10] = M[8]; e[11] = 0;
    e[12] = tx; e[13] = ty; e[14] = tz; e[15] = 1;
    m.matrixWorldNeedsUpdate = true;
    return true;
  }

  /** Obrys (`out`) powiększony o pudła żywych ciał bryły w ramie obrazu — w trzech osiach (bryła stoi w pionie). */
  obrysCial(out, rama = this._rama) {
    const st = this._stanZrodlo;
    if (!st || !(st.cs > 0)) return out;
    const R = rama || this._ramaJ, P = this._pudlo3, zapas = st.cs;
    for (let k = 0; k < st.liczbaCial && k < this._ixMin.length; k++) {
      if (this._ixMin[k] < 0 || !(st.ciala[k].zywe > 0)) continue;
      const r = this._zrodloPoz(st).ciala[k], M = r.m, o = k * 6;
      for (let i = 0; i < 8; i++) {
        const x = i & 1 ? P[o + 3] + zapas : P[o] - zapas, y = i & 2 ? P[o + 4] + zapas : P[o + 1] - zapas, z = i & 4 ? P[o + 5] + zapas : P[o + 2] - zapas;
        const wx = M[0] * x + M[1] * y + M[2] * z + r.tx, wy = M[3] * x + M[4] * y + M[5] * z + r.ty, wz = M[6] * x + M[7] * y + M[8] * z + r.tz;
        const X = R.c * wx - R.s * wy + R.tx, Y = R.s * wx + R.c * wy + R.ty;
        if (X < out.min[0]) out.min[0] = X; if (X > out.max[0]) out.max[0] = X;
        if (Y < out.min[1]) out.min[1] = Y; if (Y > out.max[1]) out.max[1] = Y;
        if (wz < out.min[2]) out.min[2] = wz; if (wz > out.max[2]) out.max[2] = wz;
      }
    }
    return out;
  }
}

export { WRAKI_MAX };
