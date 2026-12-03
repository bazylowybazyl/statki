// Generator statków 3D — fizyka okrętu: STAN KOMÓREK W OBRAZIE (moduł czysty: bez three, bez DOM, bez silnika).
//
// Obraz okrętu rysuje się w układzie OKRĘTU (ciało 0): grupa okrętu dema to rama ciała 0, więc okręt stoi w kadrze, a wraki
// jadą WZGLĘDEM niego (kamera „przyklejona” do okrętu jak kamera gry do gracza — pęd rzazu, który niesie cały okręt,
// nie wyprowadza go z kadru). Ten moduł liczy:
//  - `pozaWzgledna(st, k, out)` — poza ciała k w ramie ciała 0 (obrót wokół Z i przesunięcie): punkt okrętu p ciała k
//    leży w ramie obrazu w (c·px − s·py + tx, s·px + c·py + ty, pz);
//  - `MapaWysokosci` — najwyższy punkt geometrii okrętu nad każdym polem `krok × krok` j. (układ okrętu) — do celowania;
//  - `trafPromien(…)` — pierwszy punkt promienia kamery (rama obrazu) nad żywą komórką któregoś ciała: który ciało,
//    punkt w układzie okrętu TEGO ciała i wysokość. Martwe komórki są dla promienia puste (strzał przez dziurę leci dalej).
import { kotwicaPunktu } from './siatka.js';

/**
 * Poza ciała k względem ciała 0 (`StanCiala.ciala`, cialo.js). Zwraca false, gdy ciała nie ma.
 * @param {{ ciala: { zywe: number, c: number, s: number, tx: number, ty: number }[], liczbaCial: number }} st
 * @param {{ c: number, s: number, tx: number, ty: number }} out
 */
export function pozaWzgledna(st, k, out) {
  if (k >= st.liczbaCial) return false;
  const r = st.ciala[k], r0 = st.ciala[0];
  if (!r || !r.zywe) return false;
  // R0ᵀ (Rk p + tk − t0)
  const c0 = r0.c, s0 = r0.s;
  out.c = c0 * r.c + s0 * r.s;
  out.s = c0 * r.s - s0 * r.c;
  const dx = r.tx - r0.tx, dy = r.ty - r0.ty;
  out.tx = c0 * dx + s0 * dy;
  out.ty = -s0 * dx + c0 * dy;
  return true;
}

/**
 * Poza ciała k w RAMIE OBRAZU danej wprost (dwa okręty: rama = świat dema przesunięty i obrócony, wspólna dla obu):
 * `rama` = { c, s, tx, ty } — punkt świata (X, Y) leży w ramie w (c·X − s·Y + tx, s·X + c·Y + ty). Zwraca false, gdy
 * ciała nie ma. Z `rama` = null — rama ciała 0 tego samego stanu (jak `pozaWzgledna`).
 */
export function pozaWRamie(st, k, rama, out) {
  if (!rama) return pozaWzgledna(st, k, out);
  if (k >= st.liczbaCial) return false;
  const r = st.ciala[k];
  if (!r || !r.zywe) return false;
  out.c = rama.c * r.c - rama.s * r.s;
  out.s = rama.s * r.c + rama.c * r.s;
  out.tx = rama.c * r.tx - rama.s * r.ty + rama.tx;
  out.ty = rama.s * r.tx + rama.c * r.ty + rama.ty;
  return true;
}

/** Mapa najwyższego punktu geometrii nad polami siatki w układzie okrętu. */
export class MapaWysokosci {
  /**
   * @param {{ min: number[], max: number[] }} pudlo  obrys okrętu (układ okrętu)
   * @param {number} [krok]  bok pola [j.]
   */
  constructor(pudlo, krok = 4) {
    this.krok = krok;
    this.x0 = Math.floor(pudlo.min[0]) - krok;
    this.y0 = Math.floor(pudlo.min[1]) - krok;
    this.nx = Math.ceil((pudlo.max[0] - this.x0) / krok) + 2;
    this.ny = Math.ceil((pudlo.max[1] - this.y0) / krok) + 2;
    this.z = new Float32Array(this.nx * this.ny).fill(-Infinity);
    this.zMax = -Infinity;
    this.zMin = Infinity;
  }

  /** Dopisuje trójkąty części (pudło każdego trójkąta — zachowawczo, w górę). */
  dodaj(pos, idx) {
    const { krok, x0, y0, nx, ny, z } = this;
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ax = pos[a], bx = pos[b], cx = pos[c], ay = pos[a + 1], by = pos[b + 1], cy = pos[c + 1];
      const zt = Math.max(pos[a + 2], pos[b + 2], pos[c + 2]);
      if (zt > this.zMax) this.zMax = zt;
      const zd = Math.min(pos[a + 2], pos[b + 2], pos[c + 2]);
      if (zd < this.zMin) this.zMin = zd;
      let i0 = Math.floor((Math.min(ax, bx, cx) - x0) / krok), i1 = Math.floor((Math.max(ax, bx, cx) - x0) / krok);
      let j0 = Math.floor((Math.min(ay, by, cy) - y0) / krok), j1 = Math.floor((Math.max(ay, by, cy) - y0) / krok);
      if (i0 < 0) i0 = 0; if (j0 < 0) j0 = 0; if (i1 >= nx) i1 = nx - 1; if (j1 >= ny) j1 = ny - 1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = i + j * nx; if (zt > z[o]) z[o] = zt; }
    }
    return this;
  }

  /** Wysokość nad punktem okrętu (−Infinity — nic tam nie ma). */
  w(x, y) {
    const i = Math.floor((x - this.x0) / this.krok), j = Math.floor((y - this.y0) / this.krok);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return -Infinity;
    return this.z[i + j * this.nx];
  }
}

const _poza = { c: 1, s: 0, tx: 0, ty: 0 };

/**
 * Promień w ramie obrazu (ramie ciała 0): o + t·d, d — kierunek jednostkowy. Marsz co `krok` j. od wysokości zMax mapy w dół
 * do zMin: pierwszy punkt, który leży nie wyżej niż geometria nad ŻYWĄ komórką ciała k (komórka-kotwica punktu w układzie
 * okrętu ciała k należy dziś do k). Wynik w `out`: { k, x, y, z } — x, y w układzie okrętu ciała k. Zwraca false przy chybieniu.
 * @param {number[]} o  [x, y, z]
 * @param {number[]} d  [x, y, z]
 * @param {MapaWysokosci} mapa
 * @param {{ cialo: Int16Array, ciala: object[], liczbaCial: number }} st  StanCiala
 * @param {object} s  siatka (`ukladSiatki`)
 * @param {object} ind  `indeksNajblizszych`
 */
export function trafPromien(o, d, mapa, st, s, ind, out, krok = 1, rama = null) {
  if (!(Math.abs(d[2]) > 1e-6) || !(mapa.zMax > -Infinity)) return false;
  // odcinek promienia między płaszczyznami zMax i zMin (kamera patrzy z góry: d.z < 0)
  const skala = st.skala > 0 ? st.skala : 1;
  let ta = (mapa.zMax * skala + 1 - o[2]) / d[2], tb = (mapa.zMin * skala - 1 - o[2]) / d[2];
  if (ta > tb) { const q = ta; ta = tb; tb = q; }
  const n = Math.min(20000, Math.ceil((tb - ta) / krok) + 1);
  for (let i = 0; i <= n; i++) {
    const t = ta + (tb - ta) * (i / n);
    const X = o[0] + d[0] * t, Y = o[1] + d[1] * t, Z = o[2] + d[2] * t;
    for (let k = 0; k < st.liczbaCial; k++) {
      if (!pozaWRamie(st, k, rama, _poza)) continue;
      // punkt ramy obrazu → układ okrętu ciała k (odwrotność obrotu; okręt w skali k ma (c, s) × k — `fizyka/skala.js`)
      const qx = X - _poza.tx, qy = Y - _poza.ty;
      const k2 = _poza.c * _poza.c + _poza.s * _poza.s;
      const px = (_poza.c * qx + _poza.s * qy) / k2, py = (-_poza.s * qx + _poza.c * qy) / k2;
      if (Z > mapa.w(px, py) * skala) continue;
      const kom = kotwicaPunktu(s, ind, px, py);
      if (kom < 0 || st.cialo[kom] !== k) continue;
      out.k = k; out.x = px; out.y = py; out.z = Z; out.t = t;
      return true;
    }
  }
  return false;
}
