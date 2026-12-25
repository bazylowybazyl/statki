// BURTA LEWEJ STRONY JAKO POLE ODLEGŁOŚCI (czyste, wzorem): kadłub od strony kosmosu tam, gdzie brzeg zmienia szerokość (`../brzeg21.js`). Prosty odcinek
// to graniastosłup o stałym przekroju, skos to te same trójkąty, z których gra rysuje kadłub (`korpusOrbity21`: wiersz co ćwierć przęsła). Odległość na skosie
// liczy się więc prostopadle do ściany, a nie w przekroju, i normalna ma składową wzdłuż ringu. Pyta o to `kadlub21.js` dla boku większego niż `OD_BOKU`.
//
// Liczby wchodzą i wychodzą tablicą (`Q` = [s, bok, z, metry ze znakiem, nWzdłuż, nWPoprzek, nWGórę]), bo ułamki w argumentach zostawiają śmieci na stercie.
import { LICZB_PROFILU, PROFILE_BRZEGU, W_PELNY, profilBrzegu21 } from '../brzeg21.js';
import { PEWNE21 } from './drzewo21.js';

/** Najwęższy brzeg ma krawędź na 5500, więc bliżej osi kanału przekrój jest wszędzie ten sam, a pole liczy się po staremu. */
export const OD_BOKU = 5000;
/** Skąd biegnie w stronę brzegu pokład i spód w trójkątach skosu, liczby na trójkąt: trzy wierzchołki i pudełko. */
const WGLAB = 4000, NA_TROJKAT = 15, PUNKTOW = LICZB_PROFILU / 2, POKLAD = PROFILE_BRZEGU[0].p[1], SPOD = PROFILE_BRZEGU[0].p[LICZB_PROFILU - 1];
/** Trójkątów w jednej komórce skosu: dziewięć pól burty, pokład i spód, po dwa. */
const W_KOMORCE = 2 * (PUNKTOW + 1);

export class Burta21 {
  /** `brzeg` z `brzegOrbity21`, `Wielokat` — klasa zamkniętego przekroju, `profil` — cały przekrój kadłuba, w którym `od` jest pierwszym punktem burty. */
  constructor(brzeg, krok, obwod, Wielokat, profil, od) {
    this.krok = krok; this.obwod = obwod; this.pol = krok / 2; this.Q = new Float64Array(7); this.V = new Float64Array(4); this.miasta = [];
    // przekroje o stałej szerokości
    const kroje = new Map(), wy = new Float64Array(LICZB_PROFILU), kroj = (W) => { let k = kroje.get(W); if (k === undefined) { profilBrzegu21(W, wy); kroje.set(W, k = this.kroje.length); this.kroje.push(new Wielokat(profil.map((p, j) => (j >= od && j < od + PUNKTOW ? [wy[2 * (j - od)], wy[2 * (j - od) + 1]] : [p[0], p[1]])))); } return k; };
    this.kroje = [];
    for (const m of brzeg.miasta) {
      const n = m.W.length - 1, KROJ = new Int16Array(n).fill(-1), SKOS = new Int32Array(n).fill(-1), BLISKO = new Uint8Array(n), wiersze = [], t = [];
      for (let h = 0; h < n; h++) {
        if (m.W[h] === m.W[h + 1]) { KROJ[h] = kroj(m.W[h]); if (m.W[h] < W_PELNY) for (const j of [h - 1, h, h + 1]) if (j >= 0 && j < n) BLISKO[j] = 1; continue; }
        for (const j of [h - 1, h, h + 1]) if (j >= 0 && j < n) BLISKO[j] = 1;
        SKOS[h] = wiersze.length / LICZB_PROFILU;      // trzy wiersze: początek, środek i koniec połówki
        for (let j = 0; j <= 2; j++) { profilBrzegu21(m.W[h] + (m.W[h + 1] - m.W[h]) * j / 2, wy); wiersze.push(...wy); }
        for (let j = 0; j < 2; j++) {
          const s0 = (m.od + h / 2 + j / 4) * krok, s1 = s0 + krok / 4, w0 = wiersze.length - (3 - j) * LICZB_PROFILU, w1 = w0 + LICZB_PROFILU, punkt = (w, i) => (i < 0 ? [WGLAB, POKLAD] : i >= PUNKTOW ? [WGLAB, SPOD] : [wiersze[w + 2 * i], wiersze[w + 2 * i + 1]]);
          for (let i = -1; i < PUNKTOW; i++) { const a = [s0, ...punkt(w0, i)], b = [s1, ...punkt(w1, i)], c = [s1, ...punkt(w1, i + 1)], d = [s0, ...punkt(w0, i + 1)]; for (const T of [[a, b, c], [a, c, d]]) { t.push(...T[0], ...T[1], ...T[2]); for (let q = 0; q < 3; q++) t.push(Math.min(T[0][q], T[1][q], T[2][q])); for (let q = 0; q < 3; q++) t.push(Math.max(T[0][q], T[1][q], T[2][q])); } }
        }
      }
      this.miasta.push({ od: 2 * m.od, n, KROJ, SKOS, BLISKO, W: m.W, wiersze: Float64Array.from(wiersze), T: Float64Array.from(t) });
    }
    /** Najbliższe miejsce burty: wektor od ściany do punktu i zapasowa normalna. */
    this.B = new Float64Array(6);
  }

  /** Odległość w `Q[0…2]`; false, gdy brzeg jest tu pełny i pole ma się liczyć po staremu. */
  czytaj() {
    const Q = this.Q, s0 = Q[0], x = (s0 - this.obwod * Math.floor(s0 / this.obwod + .5)) / this.pol; let m = null;
    for (let i = 0; i < this.miasta.length; i++) { const c = this.miasta[i], v = x - c.od; if (v > 0 && v < c.n) { m = c; break; } }
    if (m === null) return false; const u = x - m.od, h = u | 0; if (m.BLISKO[h] === 0) return false;
    const B = this.B, V = this.V, bok = Q[1], z = Q[2], s = (m.od + u) * this.pol, pol = this.pol; let znak = 0; V[0] = PEWNE21 * PEWNE21; V[1] = s; B.fill(0); B[5] = 1;
    // własna połówka, potem sąsiednie, dopóki coś w nich może być bliżej
    for (let nr = 0; nr < 3; nr++) {
      const j = nr === 0 ? h : nr === 1 ? h - 1 : h + 1; if (j < 0 || j >= m.n) continue;
      const ds = nr === 0 ? 0 : nr === 1 ? (u - h) * pol : (h + 1 - u) * pol; if (ds * ds >= V[0]) continue;
      const k = m.KROJ[j];
      if (k < 0) { if (nr === 0) { V[2] = u - h; znak = this._wSkosie(m, h) ? -1 : 1; } this._skos(m, m.SKOS[j] / 3); continue; }
      if (nr > 0 && k === m.KROJ[h]) continue;      // ten sam przekrój obok nie da nic bliższego
      const P = this.kroje[k], q = P.Q; q[0] = bok; q[1] = z; P.czytaj(); const r = q[2]; if (nr === 0) znak = r < 0 ? -1 : 1;
      if (r >= PEWNE21 || r <= -PEWNE21) continue; const d2 = r * r + ds * ds; if (d2 < V[0]) { V[0] = d2; B[0] = nr === 1 ? ds : nr === 2 ? -ds : 0; B[1] = r * q[3]; B[2] = r * q[4]; B[3] = 0; B[4] = q[3]; B[5] = q[4]; }
    }
    const d = Math.sqrt(V[0]); Q[3] = znak * d; if (d < 1e-3) { Q[4] = B[3]; Q[5] = B[4]; Q[6] = B[5]; } else { const f = znak / d; Q[4] = B[0] * f; Q[5] = B[1] * f; Q[6] = B[2] * f; if (d >= PEWNE21) Q[4] = Q[5] = Q[6] = 0; }
    return true;
  }

  /** Czy punkt leży w kadłubie na skosie: przekrój trójkątów w tym miejscu drogi, ułamek połówki w `V[2]`. */
  _wSkosie(m, h) {
    const z = this.Q[2], y = this.Q[1], f = this.V[2]; if (z >= POKLAD || z <= SPOD) return false;
    const j = f < .5 ? 0 : 1, g = 2 * f - j, R = m.wiersze, a = (m.SKOS[h] + j) * LICZB_PROFILU, b = a + LICZB_PROFILU; let w = true, y0 = R[a] + (R[b] - R[a]) * g, z0 = R[a + 1];      // od osi kanału w prawo: na zewnątrz po nieparzystej liczbie ścian
    for (let i = 0; i + 1 < PUNKTOW; i++) {
      const p = 2 * i, q = p + 2, y1 = R[a + p] + (R[b + q] - R[a + p]) * g, z1 = R[a + p + 1] + (R[b + q + 1] - R[a + p + 1]) * g, y2 = R[a + q] + (R[b + q] - R[a + q]) * g, z2 = R[a + q + 1] + (R[b + q + 1] - R[a + q + 1]) * g;      // punkt na przekątnej i następny punkt przekroju
      if ((z0 > z) !== (z1 > z) && y > y0 + (y1 - y0) * (z - z0) / (z1 - z0)) w = !w;
      if ((z1 > z) !== (z2 > z) && y > y1 + (y2 - y1) * (z - z1) / (z2 - z1)) w = !w;
      y0 = y2; z0 = z2;
    }
    return w;
  }

  /** Najbliższy z trójkątów skosu numer `nr` (dwie komórki). */
  _skos(m, nr) {
    const T = m.T, V = this.V, B = this.B, s = V[1], y = this.Q[1], z = this.Q[2];
    for (let i = nr * 2 * W_KOMORCE, kon = i + 2 * W_KOMORCE; i < kon; i++) {
      const o = i * NA_TROJKAT; let a = T[o + 9] - s, b = s - T[o + 12]; let g = a > b ? a : b; g = g > 0 ? g * g : 0; a = T[o + 10] - y; b = y - T[o + 13]; if (b > a) a = b; if (a > 0) g += a * a; a = T[o + 11] - z; b = z - T[o + 14]; if (b > a) a = b; if (a > 0) g += a * a; if (g >= V[0]) continue;
      // najbliższy punkt trójkąta (Ericson, 5.1.5)
      const ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3] - ax, by = T[o + 4] - ay, bz = T[o + 5] - az, cx = T[o + 6] - ax, cy = T[o + 7] - ay, cz = T[o + 8] - az, px = s - ax, py = y - ay, pz = z - az;
      const d1 = bx * px + by * py + bz * pz, d2 = cx * px + cy * py + cz * pz, bb = bx * bx + by * by + bz * bz, cc = cx * cx + cy * cy + cz * cz, bc = bx * cx + by * cy + bz * cz, d3 = d1 - bb, d4 = d2 - bc, d5 = d1 - bc, d6 = d2 - cc; let v = 0, w = 0;
      const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
      if (d1 <= 0 && d2 <= 0) { v = 0; w = 0; } else if (d3 >= 0 && d4 <= d3) { v = 1; w = 0; } else if (vc <= 0 && d1 >= 0 && d3 <= 0) { v = d1 / (d1 - d3); w = 0; } else if (d6 >= 0 && d5 <= d6) { v = 0; w = 1; } else if (vb <= 0 && d2 >= 0 && d6 <= 0) { v = 0; w = d2 / (d2 - d6); } else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); v = 1 - w; } else { const q = 1 / (va + vb + vc); v = vb * q; w = vc * q; }
      const ex = px - v * bx - w * cx, ey = py - v * by - w * cy, ez = pz - v * bz - w * cz, r = ex * ex + ey * ey + ez * ez; if (r >= V[0]) continue;
      V[0] = r; B[0] = ex; B[1] = ey; B[2] = ez; const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; B[3] = nx / l; B[4] = ny / l; B[5] = nz / l;
    }
  }
}
