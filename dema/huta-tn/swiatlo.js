// HUTA TERRA NOVY — ŚWIATŁO nabrzeża (TSL): jedno źródło prawdy dla brył, statku, rudy i pyłu.
//
// Punkt i normalna w ramce nabrzeża [m] (`uklad.js`). Składa się z:
//   • Słońca z cieniem: mapa cienia nabrzeża (rasteryzowana raz na CPU), mapa cienia statku (raz — statek się tylko
//     przesuwa, więc mapa jedzie z nim) i cień ośmiu wywrotnic liczony wprost z ich pudeł (ruszają się co klatkę);
//   • opraw Terra Novy: ciepłe listwy pylonów i krawędzi, latarnie nad zasiekiem, turkus wręg, żar wlotu pieca;
//   • słabego nieba.
import * as THREE from 'three/webgpu';
import { If, Loop, abs, clamp, cos, dot, float, fract, int, max, min, mix, normalize, sign, sin, smoothstep, step, texture, uniform, uniformArray, vec2, vec3 } from 'three/tsl';
import { NABRZEZE, PRZESLA, SKALA, TASMA, ZASIEK } from './uklad.js';

/** Kierunek KU Słońcu w ramce nabrzeża: z lewej, od strony kamery gry, dość wysoko (wnętrze zasieku w świetle). */
export const SLONCE = Object.freeze((() => { const v = [-0.46, -0.5, 0.735], l = Math.hypot(...v); return v.map((q) => q / l); })());
const L = SLONCE;
const U_ = (() => { const l = Math.hypot(L[1], L[0]); return [-L[1] / l, L[0] / l, 0]; })();
const W_ = [L[1] * U_[2] - L[2] * U_[1], L[2] * U_[0] - L[0] * U_[2], L[0] * U_[1] - L[1] * U_[0]];

// ------------------------------------------------------------------------------------------------- mapa cienia (CPU)
const NA_M = 50;                      // stopni głębi na metr (16 bitów: ±655 m)
/** Rasteryzuje siatki [{ pos, idx, x, obrot }] w rzucie ku Słońcu. `bok` [m] — bok mapy wokół (cx, cy, cz). */
export function mapaCienia(siatki, { bok, n = 2048, srodek = [0, 0, 0] }) {
  const buf = new Uint16Array(n * n), k = n / bok;
  const cu = dot3(srodek, U_), cw = dot3(srodek, W_);
  for (const { pos, idx, x = 0, obrot = false, pomin } of siatki) {
    const m = pos.length / 3, a = new Float32Array(m), b = new Float32Array(m), c = new Float32Array(m), s = obrot ? -1 : 1;
    for (let i = 0; i < m; i++) {
      const X = s * pos[i * 3] + x, Y = s * pos[i * 3 + 1], Z = pos[i * 3 + 2];
      a[i] = (X * U_[0] + Y * U_[1] + Z * U_[2] - cu) * k + n / 2 - 0.5; b[i] = (X * W_[0] + Y * W_[1] + Z * W_[2] - cw) * k + n / 2 - 0.5;
      c[i] = (X * L[0] + Y * L[1] + Z * L[2]) * NA_M + 32768;
    }
    for (let t = 0; t < idx.length; t += 3) {
      const i = idx[t], j = idx[t + 1], l = idx[t + 2];
      if (pomin && pomin(i)) continue;
      const ux = a[j] - a[i], uy = b[j] - b[i], vx = a[l] - a[i], vy = b[l] - b[i], det = ux * vy - vx * uy;
      if (Math.abs(det) < 1e-4) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(a[i], a[j], a[l]))), x1 = Math.min(n - 1, Math.floor(Math.max(a[i], a[j], a[l])));
      const y0 = Math.max(0, Math.ceil(Math.min(b[i], b[j], b[l]))), y1 = Math.min(n - 1, Math.floor(Math.max(b[i], b[j], b[l])));
      for (let q = y0; q <= y1; q++) for (let p = x0; p <= x1; p++) {
        const f = ((p - a[i]) * vy - (q - b[i]) * vx) / det, g = ((q - b[i]) * ux - (p - a[i]) * uy) / det;
        if (f < -1e-4 || g < -1e-4 || f + g > 1.0001) continue;
        const z = c[i] + f * (c[j] - c[i]) + g * (c[l] - c[i]), o = q * n + p;
        if (z > buf[o]) buf[o] = Math.min(65535, z);
      }
    }
  }
  const d = new Uint8Array(n * n * 2);
  for (let i = 0; i < buf.length; i++) { d[i * 2] = buf[i] >>> 8; d[i * 2 + 1] = buf[i] & 255; }
  const tex = new THREE.DataTexture(d, n, n, THREE.RGFormat);
  tex.needsUpdate = true;
  return { tex, bok, n, cu, cw };
}
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ------------------------------------------------------------------------------------------------- wartości klatki
/** Wywrotnice: [x środka, strona +1 P / −1 L, wysokość osi, przechył], [para na tacy, 0, 0, 0]. */
export const MASZYNY = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, 0, 0));
export const uSwiatlo = {
  statekX: uniform(0), czas: uniform(0), statekJest: uniform(0),
  /** 0…1 — jak jasno świecą oprawy względem Słońca (przełącznik dzień / cień planety) */
  dzien: uniform(1)
};
const maszyny = uniformArray(MASZYNY, 'vec4').setName('H02_Maszyny');
const vL = vec3(...L), vU = vec3(...U_), vW = vec3(...W_);
const odw = (x) => float(1).sub(x);
const profil = (a, b, w, h) => float(1).div(a.mul(a).div(w * w).add(b.mul(b).div(h * h)).add(1));
const kroki = (x, k) => abs(fract(x.div(k).add(0.5)).sub(0.5)).mul(k);

function probka(m, p, promien) {
  const q = vec2(dot(p, vU).sub(m.cu), dot(p, vW).sub(m.cw)).div(m.bok).add(0.5).toVar(), z = dot(p, vL).toVar(), s = float(0).toVar();
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const a = texture(m.tex, q.add(vec2(i, j).mul(promien / m.n))).level(0).rg;
    const h = dot(a, vec2(65280 / NA_M, 255 / NA_M)).sub(32768 / NA_M);
    s.addAssign(odw(smoothstep(0.25, 1.1, h.sub(z))).mul((i ? 1 : 2) * (j ? 1 : 2) / 16));
  }
  const w = step(max(abs(q.x.sub(0.5)), abs(q.y.sub(0.5))), 0.495);
  return mix(float(1), s, w);
}

/**
 * Fabryka światła. `mapy` — { nabrzeze, statek } z `mapaCienia`.
 * Zwraca funkcje wklejane: `slonce(p, n, wlasna)` → 0…1, `oprawy(p, n)` → vec3, `niebo(n)` → vec3.
 */
export function utworzSwiatlo(mapy) {
  /** Cień wywrotnic: promień ku Słońcu przecina pudło pary kontenerów (albo samej tacy). `wlasna` — numer pomijanej maszyny (−1: żadna, 99: wszystkie). */
  const cienMaszyn = (p, wlasna) => {
    const wynik = float(1).toVar();
    Loop({ start: int(0), end: int(8), type: 'int', condition: '<' }, ({ i }) => {
      const a = maszyny.element(i.mul(2)), b = maszyny.element(i.mul(2).add(1));
      If(abs(float(i).sub(wlasna)).greaterThan(0.5).and(abs(a.y).greaterThan(0.5)).and(wlasna.lessThan(50)), () => {
        const s = sin(a.w).toVar(), c = cos(a.w).toVar();
        const y0 = a.y.mul(p.y).add(NABRZEZE.os).toVar(), z0 = p.z.sub(a.z).toVar(), ly = a.y.mul(vL.y).toVar();
        const o = vec3(a.y.mul(p.x).sub(a.x), y0.mul(c).add(z0.mul(s)), z0.mul(c).sub(y0.mul(s))).toVar();
        const d = vec3(a.y.mul(vL.x), ly.mul(c).add(vL.z.mul(s)), vL.z.mul(c).sub(ly.mul(s))).toVar();
        const gora = mix(float(1.2), float(16.4), b.x);
        const lo = vec3(-31.8, 1.4, -1.8), hi = vec3(31.8, 20.4, gora);
        const inv = vec3(1).div(d.add(vec3(1e-4))).toVar(), t0 = lo.sub(o).mul(inv).toVar(), t1 = hi.sub(o).mul(inv).toVar();
        const tn = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), min(t0.z, t1.z)), tf = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z)).toVar();
        const cien = smoothstep(0, 5, tf.sub(max(tn, 0))).mul(step(0.4, tf));
        wynik.mulAssign(odw(cien.mul(0.94)));
      });
    });
    return wynik;
  };
  const slonce = (p, n, wlasna = float(-1)) => {
    const q = p.add(n.mul(0.55)).toVar();
    const v = probka(mapy.nabrzeze, q, 1.1).toVar();
    v.mulAssign(mix(float(1), probka(mapy.statek, q.sub(vec3(uSwiatlo.statekX, 0, 0)), 1.2), uSwiatlo.statekJest));
    v.mulAssign(cienMaszyn(q, wlasna));
    return v.mul(uSwiatlo.dzien);
  };

  const cieplo = vec3(1, 0.56, 0.22), biel = vec3(1, 0.82, 0.6), turkus = vec3(0.06, 0.62, 0.8);
  const oprawy = (p, n) => {
    const s = sign(p.y.negate().add(1e-3)).toVar(), x = p.x.mul(s).toVar(), v = abs(p.y).toVar(), z = p.z.toVar(), nv = n.y.mul(s).negate().toVar();
    const suma = vec3(0).toVar();
    // listwy pylonów od strony zasieku i statku
    const dx = kroki(x, PRZESLA[0] - PRZESLA[1]).toVar(), pas = odw(smoothstep(150, 172, abs(x)));
    const pyl = profil(dx, v.sub(63.5), 7, 8).mul(profil(z.add(9), float(0), 15, 1)).mul(pas).mul(clamp(nv.negate().mul(0.35).add(0.75), 0.2, 1.1));
    suma.addAssign(cieplo.mul(pyl.mul(1.15)));
    suma.addAssign(cieplo.mul(profil(dx.sub(5), v.sub(46), 6, 8).mul(profil(z.add(8), float(0), 13, 1)).mul(pas).mul(0.75)));
    // latarnie wzdłuż zasieku co 39 m: światło na kopiec i taras
    const lx = kroki(x, 39).toVar(), wys = max(float(-13).sub(z), 0).toVar();
    const st = odw(smoothstep(158, 176, abs(x)));
    const d2 = lx.mul(lx).add(v.sub(112).mul(v.sub(112))).add(wys.mul(wys)).toVar();
    const kier = normalize(vec3(0, v.sub(112).negate(), wys.add(3)));
    suma.addAssign(biel.mul(float(330).div(d2.add(300)).mul(clamp(nv.mul(kier.y).add(n.z.mul(kier.z)).mul(0.7).add(0.3), 0, 1)).mul(st).mul(uSwiatlo.dzien.mul(-0.42).add(0.92))));
    // listwa krawędzi nabrzeża i korony zasieku
    suma.addAssign(cieplo.mul(profil(v.sub(35.6), z.add(23.8), 3.4, 1.4).mul(0.32)));
    suma.addAssign(cieplo.mul(profil(min(abs(v.sub(58.6)), abs(v.sub(111.8))), z.add(24.2), 2.2, 2.6).mul(st).mul(0.4)));
    // turkus głowic wręg i światła dna zatoki
    const wr = kroki(x, 19.48);
    suma.addAssign(turkus.mul(profil(v.sub(30.6), z.add(26), 2.6, 2.6).mul(profil(wr.sub(5.8), float(0), 3, 1)).mul(0.9)));
    suma.addAssign(cieplo.mul(profil(v.sub(31.6), z.add(42.5), 5, 6).mul(profil(wr, float(0), 3.4, 1)).mul(1.1)));
    suma.addAssign(cieplo.mul(profil(v.sub(26), z.add(66), 5, 7).mul(0.36).mul(odw(smoothstep(330, 420, abs(p.x))))));
    // wykop taśmy
    const wyk = smoothstep(158, 164, x).mul(odw(smoothstep(300, 330, x)));
    suma.addAssign(cieplo.mul(profil(min(abs(v.sub(73.6)), abs(v.sub(96.8))), z.add(25.4), 2.4, 5).mul(wyk).mul(1.1)));
    // żar pieca: bije z portalu wzdłuż taśmy
    const xk = TASMA.koniec[0] * SKALA, ex = x.sub(xk + 6).toVar(), ev = v.sub(ZASIEK.gateZ * SKALA).toVar(), ez = z.add(10).toVar();
    const r2 = ex.mul(ex).add(ev.mul(ev)).add(ez.mul(ez)).toVar(), rn = vec3(ex, ev, ez).negate().div(max(float(1), r2.sqrt()));
    const migot = sin(uSwiatlo.czas.mul(7.3)).mul(sin(uSwiatlo.czas.mul(4.1).add(1.7))).mul(0.08).add(0.94);
    suma.addAssign(vec3(1, 0.27, 0.05).mul(float(620).div(r2.add(110)).mul(clamp(n.x.mul(s).mul(rn.x).add(nv.mul(rn.y)).add(n.z.mul(rn.z)).mul(0.6).add(0.45), 0, 1)).mul(migot).mul(smoothstep(-95, -20, ex))));
    return suma;
  };
  const niebo = (n) => mix(vec3(0.028, 0.026, 0.03), vec3(0.085, 0.098, 0.128), n.z.mul(0.5).add(0.5)).mul(uSwiatlo.dzien.mul(0.7).add(0.3));
  return { slonce, oprawy, niebo, L: vL };
}
export const pomocnicze = { odw, profil, kroki };
