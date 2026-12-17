// Jeden trwały fałd na płytę. Poza szkieletu zostaje niezależna od lokalnej
// deformacji. Dane łuku w pozie przechodzą do migawki i zostają po oderwaniu.
import { LUK, MAX_MOC, POZA_FLOAT } from './mocowania.js';
import { przygotujLuk } from './geometriaTrafien.js';
import { zawin } from './luk.js';

const _v = new Float64Array(3);
const DRGANIE_S = 0.85;

export class Odgiecia {
  constructor(n, aabb, trafienia) {
    this.wgniot = new Float32Array(n);
    this.zawias = new Int32Array(n);
    this.koniec = new Int32Array(n);
    this.brzeg = new Float32Array(n * 3);
    this.trafienia = trafienia;
    this.aabb = trafienia?.aabb || aabb;
    this.pudla = new Float32Array(n * 6);
    this.kand = new Int32Array(n);
    this.zapas = 0;
    this.grubosc = new Float32Array(n);
    this.kat = new Float32Array(n);
    this.lok = new Int32Array(n).fill(-1);
    this.lista = new Int32Array(n);
    this.n = 0;
    this.drgaja = new Int32Array(n);
    this.nDrga = 0;
    this.czas = new Float32Array(n);
  }

  // Pierwsze trafienie wybiera brzeg. Kolejne pogłębiają to samo zagięcie, również po obrocie wraku.
  traf(st, o, b, x, y, z, nx, ny, nz, sila, traf) {
    if (st.M.typ[o] !== 0 || st.stan[o] !== 0 || !(st.hpMax[o] > 0)) return;
    const nowa = this.lok[o] < 0;
    // Przy dobiciu zwiniętej płyty małym impulsem zachowaj jej krzywiznę.
    if (!nowa && st.hp[o] <= 1e-6 && this.kat[o] >= Math.min(2.6, 1.05 + 0.6 * sila)) return;
    if (nowa) {
      if (!this._kierunek(st, o, b, x, y, z, nx, ny, nz)) return;
      this.lok[o] = this.n;
      this.lista[this.n++] = o;
    } else if (traf && traf.x0 !== undefined) {
      // Powtórne trafienie w już zakrzywioną powierzchnię: punkt z barycentrycznych
      // trójkąta w P0. Starsze uszkodzenia stabilizują położenie fałdu.
      const P = st.poza, j = b + LUK;
      const w = Math.min(0.65, sila / (1 - st.hp[o] / st.hpMax[o]));
      const dx = traf.x0 - P[j], dy = traf.y0 - P[j + 1], dz = traf.z0 - P[j + 2];
      const h = dx * P[j + 8] + dy * P[j + 9] + dz * P[j + 10];
      P[j] += w * (dx - h * P[j + 8]);
      P[j + 1] += w * (dy - h * P[j + 9]);
      P[j + 2] += w * (dz - h * P[j + 10]);
      P[j + 7] += w * (dx * P[j + 4] + dy * P[j + 5] + dz * P[j + 6]);
    }
    const zerwana = st.hp[o] <= 1e-6, u = 1 - st.hp[o] / st.hpMax[o];
    const L = st.poza[b + LUK + 3];
    this.wgniot[o] = L * 0.085 * Math.min(1, u * 5);
    // Lekkie uderzenie zostawia wgniot. Przy silnym koniec łuku zawraca.
    // Zerwanie jednym ciosem zwija samą blachę bez obrotu całego obiektu.
    this.kat[o] = zerwana ? Math.min(2.6, 1.65 + 0.6 * (sila - 1)) :
      Math.max(0, u - 0.15) * (1.55 + 1.85 * u);
    if (!zerwana && u > 0.8) {
      if (!this.czas[o]) this.drgaja[this.nDrga++] = o;
      this.czas[o] = DRGANIE_S;
    }
    this.naloz(st, o, b);
    st._brud(o);
  }

  zdejmij(o) {
    const i = this.lok[o];
    if (!(i >= 0)) return;
    const j = this.lista[--this.n];
    this.lista[i] = j;
    this.lok[j] = i;
    this.lok[o] = -1;
    if (!this.n) this.zapas = 0;
  }

  // Przy wielu odłamkach większość krótkich odcinków mija wszystkie odgięte płyty.
  // Pudło w ramie M zmienia się tylko przy zapisie pozy, test nie wymaga obrotu promienia.
  kandydaci(x, y, z, ex, ey, ez) {
    const x0 = Math.min(x, ex), y0 = Math.min(y, ey), z0 = Math.min(z, ez);
    const x1 = Math.max(x, ex), y1 = Math.max(y, ey), z1 = Math.max(z, ez);
    const A = this.pudla;
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      const o = this.lista[i], b = o * 6;
      if (this.aabb && (x1 < A[b] || x0 > A[b + 3] || y1 < A[b + 1] || y0 > A[b + 4] || z1 < A[b + 2] || z0 > A[b + 5])) continue;
      this.kand[n++] = o;
    }
    return n;
  }

  krok(st, dt) {
    for (let i = this.nDrga - 1; i >= 0; i--) {
      const o = this.drgaja[i];
      this.czas[o] = Math.max(0, this.czas[o] - dt);
      if (!this.czas[o] || st.stan[o]) this.drgaja[i] = this.drgaja[--this.nDrga];
      if (st.stan[o]) continue;
      this.naloz(st, o, o * POZA_FLOAT);
      st._brud(o);
    }
  }

  _kierunek(st, o, b, x, y, z, nx, ny, nz) {
    const P = st.poza, M = st.M, A = M.punkt, start = o * MAX_MOC * 3, end = start + M.nMoc[o] * 3;
    x -= P[b + 3]; y -= P[b + 7]; z -= P[b + 11];
    const px = P[b] * x + P[b + 4] * y + P[b + 8] * z;
    const py = P[b + 1] * x + P[b + 5] * y + P[b + 9] * z;
    const pz = P[b + 2] * x + P[b + 6] * y + P[b + 10] * z;
    let a = start, c = start, min = Infinity, max = -1;
    for (let i = start; i < end; i += 3) {
      const dx = A[i] - px, dy = A[i + 1] - py, dz = A[i + 2] - pz, d = dx * dx + dy * dy + dz * dz;
      if (d < min) { min = d; c = i; }
      if (d >= max) { max = d; a = i; }
    }
    const dx = A[c] - A[a], dy = A[c + 1] - A[a + 1], dz = A[c + 2] - A[a + 2];
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(l > 1e-4)) return false;
    const fx = dx / l, fy = dy / l, fz = dz / l;
    const hx = P[b] * nx + P[b + 4] * ny + P[b + 8] * nz;
    const hy = P[b + 1] * nx + P[b + 5] * ny + P[b + 9] * nz;
    const hz = P[b + 2] * nx + P[b + 6] * ny + P[b + 10] * nz;
    // Normalna największego trójkąta mocowań na odcinku a–c. Przy współliniowych
    // mocowaniach zostaje rzut normalnej trafienia prostopadle do tego odcinka.
    const dot = fx * hx + fy * hy + fz * hz;
    let vx = hx - fx * dot, vy = hy - fy * dot, vz = hz - fz * dot, pole = 1e-8;
    for (let i = start; i < end; i += 3) {
      const ex = A[i] - A[a], ey = A[i + 1] - A[a + 1], ez = A[i + 2] - A[a + 2];
      const rx = fy * ez - fz * ey, ry = fz * ex - fx * ez, rz = fx * ey - fy * ex;
      const s = rx * rx + ry * ry + rz * rz;
      if (s > pole) { pole = s; vx = rx; vy = ry; vz = rz; }
    }
    // W rzadkim szkielecie mocowania mogą leżeć daleko pod poszyciem.
    // Płaszczyznę blachy wyznacza największy trójkąt oryginalnego GLB.
    const S = this.trafienia;
    if (S) {
      const V = S.pos, T = S.tri;
      let pole2 = 1e-8;
      for (let t = S.triStart[o]; t < S.triStart[o + 1]; t += 3) {
        const i = T[t] * 3, j = T[t + 1] * 3, k = T[t + 2] * 3;
        const ax = V[j] - V[i], ay = V[j + 1] - V[i + 1], az = V[j + 2] - V[i + 2];
        const bx = V[k] - V[i], by = V[k + 1] - V[i + 1], bz = V[k + 2] - V[i + 2];
        const u = ay * bz - az * by, v = az * bx - ax * bz, w = ax * by - ay * bx;
        const s = u * u + v * v + w * w;
        if (s > pole2) { pole2 = s; vx = u; vy = v; vz = w; }
      }
    }
    const h = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (!(h > 1e-5)) return false;
    const sign = (vx * hx + vy * hy + vz * hz < 0 ? -1 : 1) / h;
    const j = b + LUK, i = o * 3, C = M.srodek;
    const ux = vx * sign, uy = vy * sign, uz = vz * sign;
    // Rzut trafienia na środkową warstwę. Dla eksplozji poza płytą
    // ograniczamy punkt przyłożenia do jej pudła.
    const B = this.aabb, k = o * 6;
    let rx = (B ? Math.max(B[k], Math.min(B[k + 3], px)) : px) - C[i];
    let ry = (B ? Math.max(B[k + 1], Math.min(B[k + 4], py)) : py) - C[i + 1];
    let rz = (B ? Math.max(B[k + 2], Math.min(B[k + 5], pz)) : pz) - C[i + 2];
    const g = rx * ux + ry * uy + rz * uz;
    rx -= g * ux; ry -= g * uy; rz -= g * uz;
    const d = Math.sqrt(rx * rx + ry * ry + rz * rz);
    P[j] = C[i] + rx; P[j + 1] = C[i + 1] + ry; P[j + 2] = C[i + 2] + rz;
    const blisko = d < 0.06 * l;
    let tx = rx, ty = ry, tz = rz;
    if (blisko) {
      const sk = fx * ux + fy * uy + fz * uz;
      tx = fx - ux * sk; ty = fy - uy * sk; tz = fz - uz * sk;
    }
    const dl = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (dl < 1e-6) return false;
    tx /= dl; ty /= dl; tz /= dl;
    P[j + 4] = tx; P[j + 5] = ty; P[j + 6] = tz;
    P[j + 8] = ux; P[j + 9] = uy; P[j + 10] = uz;
    let lo = Infinity, hi = -Infinity;
    for (let q = start; q < end; q += 3) {
      const t = (A[q] - C[i]) * tx + (A[q + 1] - C[i + 1]) * ty + (A[q + 2] - C[i + 2]) * tz;
      if (t < lo) { lo = t; a = q; }
      if (t > hi) { hi = t; c = q; }
    }
    if (S) {
      lo = Infinity; hi = -Infinity;
      const V = S.pos;
      for (let t = S.triStart[o]; t < S.triStart[o + 1]; t++) {
        const q = S.tri[t] * 3;
        const f = (V[q] - C[i]) * tx + (V[q + 1] - C[i + 1]) * ty + (V[q + 2] - C[i + 2]) * tz;
        lo = Math.min(lo, f); hi = Math.max(hi, f);
      }
    }
    const L = Math.max(0.35 * l, (hi - lo) * 0.73);
    P[j + 3] = L; P[j + 7] = Math.max(0.42 * L, L - hi + rx * tx + ry * ty + rz * tz);
    this.zawias[o] = a; this.koniec[o] = c;
    let gr = 0;
    for (let r = 0; r < 3; r++) {
      const z = C[i + r];
      gr += Math.abs(P[j + 8 + r]) * (B ? Math.max(z - B[k + r], B[k + r + 3] - z) : M.rozmiar[o]);
    }
    this.grubosc[o] = gr;
    return true;
  }

  naloz(st, o, b) {
    const P = st.poza, j = b + LUK, t = this.czas[o] / DRGANIE_S;
    const kat = this.kat[o] + (t > 0 ? 0.085 * t * t * Math.sin((1 - t) * 10 * Math.PI) : 0);
    P[j + 11] = kat; P[b + 19] = this.wgniot[o];

    // Przesunięcie środka łuku + obrót warstwy o maksymalnej grubości
    // oraz odcinka za łukiem. Dotyczy też odłamków w locie.
    const k = o * 6, B = this.aabb, L = P[j + 3];
    let ogon = P[j + 7] - L;
    for (let r = 0; r < 3; r++) {
      const f = P[j + 4 + r];
      ogon += B ? f * (B[k + r + (f > 0 ? 3 : 0)] - P[j + r]) : st.M.rozmiar[o];
    }
    const luk = kat > 1e-4 ? L * Math.sqrt((1 - Math.sin(kat) / kat) ** 2 + ((1 - Math.cos(kat)) / kat) ** 2) : 0;
    const zap = luk + 2 * Math.sin(kat * 0.5) * (Math.max(0, ogon) + this.grubosc[o]) + this.wgniot[o] + Math.max(0, st.ugiecie[o]);
    st.zapasPozy[o] = zap;
    if (st.hp[o] <= 1e-6) return; // za chwilę odłam, bez próbek styku
    const S = kat > 0 && this.trafienia?.zagiete;
    if (S) {
      // Styk z innym kadłubem przy najbardziej wystającym wierzchołku łuku.
      przygotujLuk(S, P, o, b);
      const q = S.brzeg[o];
      _v[0] = S.wygiete[q]; _v[1] = S.wygiete[q + 1]; _v[2] = S.wygiete[q + 2];
    } else {
      const A = st.M.punkt, i = this.koniec[o], q = b + 12 + (i / 3 - o * MAX_MOC) * 4;
      zawin(P, b, A[i], A[i + 1], A[i + 2], _v, 0);
      _v[0] += P[q]; _v[1] += P[q + 1]; _v[2] += P[q + 2];
    }
    const pudlo = S ? S.aabb : B, margines = S ? 0.01 : zap + 0.01;
    for (let r = 0; r < 3; r++) {
      const w = b + r * 4;
      this.brzeg[o * 3 + r] = P[w] * _v[0] + P[w + 1] * _v[1] + P[w + 2] * _v[2] + P[w + 3];
      if (!pudlo) continue;
      let min = P[w + 3], max = min;
      for (let u = 0; u < 3; u++) {
        const lo = P[w + u] * pudlo[k + u], hi = P[w + u] * pudlo[k + u + 3];
        min += Math.min(lo, hi); max += Math.max(lo, hi);
      }
      this.pudla[k + r] = min - margines;
      this.pudla[k + r + 3] = max + margines;
    }
    this.zapas = Math.max(this.zapas, zap);
  }
}
