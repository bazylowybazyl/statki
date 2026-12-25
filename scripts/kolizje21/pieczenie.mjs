// WYPIEK POLA ODLEGŁOŚCI ZE ZNAKIEM z siatki trójkątów do cegieł czytanych przez `src/game/ringStocznia/bryly21/cegly21.js`.
//
//   const p = upiecz({ pos, idx, oczko: 16 });      // metry, osie modelu
//   → { oczko, od: [x, y, z], bloki: [bx, by, bz], zgrubne: Int8Array, adres: Int32Array, cegly: Int8Array, raport }
//
// Blok ma 8 oczek. W rogach bloków stoi wartość zgrubna, a blok, w którym sama interpolacja rogów by się pomyliła, ma cegłę: 3³, 5³ albo 9³
// wartości, najrzadszą, która trzyma się prawdy. Zawyżyć odległość wolno o `ponad`, zaniżyć przy ścianie o `blad` (rdzeń ufa, że pole nie zawyża).
//
// ZNAK. Modele ringu mają jedną stronę ścian, bywają bez dna i wchodzą w siebie, więc sam zwrot najbliższego trójkąta nie wystarcza:
//  - wolne jest to, dokąd z zewnątrz (albo z zadanych punktów — `ziarna`) da się dojść po krawędziach siatki, nie przecinając ściany;
//  - pełne jest też to, co z co najmniej czterech z sześciu kierunków leży za licem ściany (dom bez podłogi);
//  - zakamarek, do którego prowadzi tylko szpara węższa niż ok. 2,5 oczka, jest pełny: okręt tam nie wejdzie, a cegieł jest mniej.
// CIENKA PŁYTA ma wolne po obu stronach i w siatce oczek by przepadła. Dostaje rdzeń: pole przy niej to odległość pomniejszona o `grubosc`,
// a gdzie to nie wystarcza, rogi oczka schodzą o resztę, więc w środku jest zawsze ujemne. Wynik mówi, ile próbek powierzchni jest nadal nad zerem (`raport.gubi`).
import { kodOdleglosci, LICZBY } from '../../src/game/ringStocznia/bryly21/cegly21.js';

const BL = 8, BOK = BL + 1, CEGLA = BOK ** 3;

// ── Drzewo trójkątów: kwadrat odległości punktu od siatki ──
export class Drzewo {
  constructor(pos, idx) {
    const n = idx.length / 3, T = this.T = new Float64Array(n * 9), sr = new Float64Array(n * 3), kol = new Uint32Array(n);
    for (let t = 0; t < n; t++) { kol[t] = t; for (let k = 0; k < 3; k++) { let s = 0; for (let v = 0; v < 3; v++) { const q = pos[idx[t * 3 + v] * 3 + k]; T[t * 9 + v * 3 + k] = q; s += q; } sr[t * 3 + k] = s / 3; } }
    const maks = Math.max(1, 4 * Math.ceil(n / 4)), P = this.P = new Float64Array(maks * 6 + 60), L = this.L = new Int32Array(maks * 2 + 20); this.ile = 0;
    const buduj = (a, b) => {
      const w = this.ile++, p = w * 6; let x0 = 1e30, y0 = 1e30, z0 = 1e30, x1 = -1e30, y1 = -1e30, z1 = -1e30, cx0 = 1e30, cy0 = 1e30, cz0 = 1e30, cx1 = -1e30, cy1 = -1e30, cz1 = -1e30;
      for (let i = a; i < b; i++) {
        const t = kol[i], q = t * 9; for (let v = 0; v < 9; v += 3) { const x = T[q + v], y = T[q + v + 1], z = T[q + v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
        const x = sr[t * 3], y = sr[t * 3 + 1], z = sr[t * 3 + 2]; if (x < cx0) cx0 = x; if (x > cx1) cx1 = x; if (y < cy0) cy0 = y; if (y > cy1) cy1 = y; if (z < cz0) cz0 = z; if (z > cz1) cz1 = z;
      }
      P[p] = x0; P[p + 1] = y0; P[p + 2] = z0; P[p + 3] = x1; P[p + 4] = y1; P[p + 5] = z1;
      const dx = cx1 - cx0, dy = cy1 - cy0, dz = cz1 - cz0, os = dx >= dy && dx >= dz ? 0 : dy >= dz ? 1 : 2;
      if (b - a <= 4 || Math.max(dx, dy, dz) < 1e-9) { L[w * 2] = ~a; L[w * 2 + 1] = b - a; return w; }
      const c = os === 0 ? (cx0 + cx1) / 2 : os === 1 ? (cy0 + cy1) / 2 : (cz0 + cz1) / 2; let i = a, j = b - 1;
      while (i <= j) { if (sr[kol[i] * 3 + os] < c) i++; else { const q = kol[i]; kol[i] = kol[j]; kol[j] = q; j--; } }
      if (i === a || i === b) i = (a + b) >> 1;
      L[w * 2] = buduj(a, i); L[w * 2 + 1] = buduj(i, b); return w;
    };
    if (n) buduj(0, n);
    const U = this.U = new Float64Array(n * 9); for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) U[i * 9 + k] = T[kol[i] * 9 + k];
    this.stos = new Int32Array(256); this.stosD = new Float64Array(256);
  }
  /** Najmniejszy kwadrat odległości nie większy niż `d2`. */
  blisko(x, y, z, d2) {
    if (!this.ile) return d2;
    const { P, L, U, stos, stosD } = this; let n = 0; stos[0] = 0; stosD[0] = 0; n = 1;
    while (n) {
      const w = stos[--n]; if (stosD[n] >= d2) continue; const l = L[w * 2];
      if (l < 0) {
        for (let i = ~l, e = i + L[w * 2 + 1]; i < e; i++) {
          const o = i * 9, ax = U[o], ay = U[o + 1], az = U[o + 2], abx = U[o + 3] - ax, aby = U[o + 4] - ay, abz = U[o + 5] - az, acx = U[o + 6] - ax, acy = U[o + 7] - ay, acz = U[o + 8] - az, apx = x - ax, apy = y - ay, apz = z - az;
          let s, t; const d1 = abx * apx + aby * apy + abz * apz, d3 = acx * apx + acy * apy + acz * apz;
          if (d1 <= 0 && d3 <= 0) { s = 0; t = 0; } else {
            const aa = abx * abx + aby * aby + abz * abz, ab = abx * acx + aby * acy + abz * acz, cc = acx * acx + acy * acy + acz * acz, d5 = d1 - aa, d6 = d3 - ab;
            if (d5 >= 0 && d6 <= d5) { s = 1; t = 0; } else {
              const vc = d1 * d6 - d5 * d3;
              if (vc <= 0 && d1 >= 0 && d5 <= 0) { s = d1 / (d1 - d5); t = 0; } else {
                const d7 = d1 - ab, d8 = d3 - cc;
                if (d8 >= 0 && d7 <= d8) { s = 0; t = 1; } else {
                  const vb = d7 * d3 - d1 * d8;
                  if (vb <= 0 && d3 >= 0 && d8 <= 0) { s = 0; t = d3 / (d3 - d8); } else {
                    const va = d5 * d8 - d7 * d6;
                    if (va <= 0 && d6 - d5 >= 0 && d7 - d8 >= 0) { t = (d6 - d5) / (d6 - d5 + (d7 - d8)); s = 1 - t; } else { const q = 1 / (va + vb + vc); s = vb * q; t = vc * q; }
                  }
                }
              }
            }
          }
          const ex = apx - abx * s - acx * t, ey = apy - aby * s - acy * t, ez = apz - abz * s - acz * t, q = ex * ex + ey * ey + ez * ez; if (q < d2) d2 = q;
        }
        continue;
      }
      const r = L[w * 2 + 1], pa = l * 6, pb = r * 6;
      let ux = P[pa] - x > 0 ? P[pa] - x : x - P[pa + 3] > 0 ? x - P[pa + 3] : 0, uy = P[pa + 1] - y > 0 ? P[pa + 1] - y : y - P[pa + 4] > 0 ? y - P[pa + 4] : 0, uz = P[pa + 2] - z > 0 ? P[pa + 2] - z : z - P[pa + 5] > 0 ? z - P[pa + 5] : 0; const da = ux * ux + uy * uy + uz * uz;
      ux = P[pb] - x > 0 ? P[pb] - x : x - P[pb + 3] > 0 ? x - P[pb + 3] : 0; uy = P[pb + 1] - y > 0 ? P[pb + 1] - y : y - P[pb + 4] > 0 ? y - P[pb + 4] : 0; uz = P[pb + 2] - z > 0 ? P[pb + 2] - z : z - P[pb + 5] > 0 ? z - P[pb + 5] : 0; const db = ux * ux + uy * uy + uz * uz;
      if (da < db) { if (db < d2) { stos[n] = r; stosD[n++] = db; } if (da < d2) { stos[n] = l; stosD[n++] = da; } } else { if (da < d2) { stos[n] = l; stosD[n++] = da; } if (db < d2) { stos[n] = r; stosD[n++] = db; } }
    }
    return d2;
  }
}

/** Drobne kawałki siatki (lampy, poręcze, kable) odpadają: składowa spójna o przekątnej pudła poniżej `prog` metrów. */
export function bezDrobiazgu(pos, idx, prog) {
  const klucze = new Map(), n = pos.length / 3, nr = new Int32Array(n), ojciec = [];
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos[i * 3] * 8)},${Math.round(pos[i * 3 + 1] * 8)},${Math.round(pos[i * 3 + 2] * 8)}`; let w = klucze.get(k); if (w === undefined) { w = ojciec.length; ojciec.push(w); klucze.set(k, w); } nr[i] = w; }
  const kto = (i) => { while (ojciec[i] !== i) { ojciec[i] = ojciec[ojciec[i]]; i = ojciec[i]; } return i; };
  for (let t = 0; t < idx.length; t += 3) { const a = kto(nr[idx[t]]), b = kto(nr[idx[t + 1]]), c = kto(nr[idx[t + 2]]); ojciec[b] = a; ojciec[kto(c)] = a; }
  const pud = new Map(); for (let i = 0; i < n; i++) { const k = kto(nr[i]); let p = pud.get(k); if (!p) pud.set(k, p = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let q = 0; q < 3; q++) { const v = pos[i * 3 + q]; if (v < p[q]) p[q] = v; if (v > p[q + 3]) p[q + 3] = v; } }
  const wy = []; for (let t = 0; t < idx.length; t += 3) { const p = pud.get(kto(nr[idx[t]])); if (Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]) >= prog) wy.push(idx[t], idx[t + 1], idx[t + 2]); }
  return Uint32Array.from(wy);
}

/** Dokładna odległość środków oczek od zbioru `zero` (Felzenszwalb po trzech osiach) [oczka], najwyżej `sufit`. */
function odZbioru(zero, nx, ny, nz) {
  const D = new Float32Array(nx * ny * nz), N = Math.max(nx, ny, nz), f = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1), B = 1e12;
  for (let i = 0; i < D.length; i++) D[i] = zero(i) ? 0 : B;
  const os = (od, krok, n) => {
    let jest = false; for (let q = 0; q < n; q++) { f[q] = D[od + q * krok]; if (f[q] < B) jest = true; } if (!jest) return;
    let k = 0; v[0] = 0; z[0] = -1e18; z[1] = 1e18;
    for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); } while (s <= z[k] && --k >= 0); v[++k] = q; z[k] = s; z[k + 1] = 1e18; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; D[od + q * krok] = Math.min(B, (q - p) * (q - p) + f[p]); }
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) os(nx * (j + ny * k), 1, nx);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) os(i + nx * ny * k, nx, ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) os(i + nx * j, nx * ny, nz);
  for (let i = 0; i < D.length; i++) D[i] = Math.sqrt(D[i]);
  return D;
}

/**
 * `ziarna` — [[x, y, z], …]: skąd liczy się wolne miejsce (tunel: jego oś), `sciany` — ['y0', 'z1', …]: z których ścian pudła; bez obu z całego brzegu. `granica` — [x0, x1]: zalewanie nie
 * wychodzi poza te x (tunel otwarty na końcach). `pudlo` — wymuszone pudło [x0, y0, z0, x1, y1, z1]. `wypelnij` — czy zamykać zakamarki.
 * `pelne` — [[y0, z0, y1, z1, x0?, x1?], …]: pasy przekroju, w których stoi już coś innego (kadłub za ścianą dworca): wolne miejsce tamtędy nie wchodzi. Z `x0`, `x1` pas
 *   ma początek i koniec wzdłuż modelu.
 * `pelnePod` — z: poniżej wszystko jest pełne (dom stoi na gruncie, którego model nie ma).
 */
export function upiecz({ pos, idx, oczko: h, drobne = 14, wypelnij = true, ziarna = null, sciany = null, granica = null, pudlo = null, pelnePod = -Infinity, pelne = null, zapas = 1.01, blad = Math.max(3, .25 * h), grubosc = Math.max(.35 * h, Math.min(.5 * h + 1, 8)) }) {
  const t0 = Date.now(); if (drobne > 0) idx = bezDrobiazgu(pos, idx, drobne);
  const lo = [1e30, 1e30, 1e30], hi = [-1e30, -1e30, -1e30];
  for (let i = 0; i < idx.length; i++) for (let k = 0; k < 3; k++) { const v = pos[idx[i] * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  if (pudlo) for (let k = 0; k < 3; k++) { lo[k] = pudlo[k]; hi[k] = pudlo[k + 3]; }
  const B = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k] + 2 * zapas * h) / (BL * h)))), od = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2 - B[k] * BL * h / 2);
  const [nx, ny, nz] = B.map((b) => b * BL + 1), N = nx * ny * nz, sy = nx, sz = nx * ny; if (N > 9e7) throw new Error(`za duże pole: ${nx} × ${ny} × ${nz}`);

  // ── Przecięcia prostych siatki ze ścianami: krawędzie zamknięte i głosy „za licem” ──
  const zamkniete = new Uint8Array(N), glosy = new Uint8Array(N), wym = [nx, ny, nz], krok = [1, sy, sz], DR = [.0137 * h, .0071 * h];
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3, nb = wym[b], nc = wym[c], na = wym[a], ile = new Int32Array(nb * nc + 1); let gl = null, zn = null;
    for (let przebieg = 0; przebieg < 2; przebieg++) {
      if (przebieg) { let s = 0; for (let i = 0; i <= nb * nc; i++) { const q = ile[i]; ile[i] = s; s += q; } gl = new Float32Array(s); zn = new Int8Array(s); }
      for (let t = 0; t < idx.length; t += 3) {
        const p = idx[t] * 3, q = idx[t + 1] * 3, r = idx[t + 2] * 3, x0 = pos[p + b] - od[b] - DR[0], y0 = pos[p + c] - od[c] - DR[1], x1 = pos[q + b] - od[b] - DR[0], y1 = pos[q + c] - od[c] - DR[1], x2 = pos[r + b] - od[b] - DR[0], y2 = pos[r + c] - od[c] - DR[1];
        const po = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0); if (Math.abs(po) < 1e-9) continue;
        const i0 = Math.max(0, Math.ceil(Math.min(x0, x1, x2) / h)), i1 = Math.min(nb - 1, Math.floor(Math.max(x0, x1, x2) / h)), j0 = Math.max(0, Math.ceil(Math.min(y0, y1, y2) / h)), j1 = Math.min(nc - 1, Math.floor(Math.max(y0, y1, y2) / h));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const X = i * h, Y = j * h, l1 = ((X - x0) * (y2 - y0) - (Y - y0) * (x2 - x0)) / po, l2 = ((x1 - x0) * (Y - y0) - (y1 - y0) * (X - x0)) / po; if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue;
          const k = i + nb * j; if (!przebieg) { ile[k]++; continue; }
          const m = ile[k]++; gl[m] = (pos[p + a] + (pos[q + a] - pos[p + a]) * l1 + (pos[r + a] - pos[p + a]) * l2 - od[a]) / h; zn[m] = po > 0 ? 1 : -1;
        }
      }
    }
    // po drugim przebiegu ile[k] to koniec kolumny k
    for (let j = 0; j < nc; j++) for (let i = 0; i < nb; i++) {
      const k = i + nb * j, e = ile[k], s = k ? ile[k - 1] : 0; if (e === s) continue; const kol = []; for (let m = s; m < e; m++) kol.push([gl[m], zn[m]]); kol.sort((p, q) => p[0] - q[0]);
      const baza = i * krok[b] + j * krok[c]; let suma = 0; for (const w of kol) { suma += w[1]; const q = Math.floor(w[0]); if (q >= 0 && q < na - 1) zamkniete[baza + q * krok[a]] |= 1 << a; }
      for (let q = 0, m = 0, przed = 0; q < na; q++) { while (m < kol.length && kol[m][0] <= q) przed += kol[m++][1]; const g = baza + q * krok[a]; if (suma - przed >= 1) glosy[g]++; if (-przed >= 1) glosy[g]++; }
    }
  }
  // Głosy mylą się przy otwartych arkuszach: pojedyncze oczka w powietrzu. Zostaje skupisko, które domykają głównie prawdziwe ściany, a nie dziury.
  const stos = new Int32Array(N), kPod = Math.ceil((pelnePod - od[2]) / h); let ns = 0;
  {
    const byly = new Uint8Array(N), kol = []; for (let s = 0; s < N; s++) {
      if (glosy[s] < 4 || byly[s]) continue; let sciany_ = 0, dziury = 0; kol.length = 0; ns = 0; stos[ns++] = s; byly[s] = 1;
      const idz = (q, zam) => { if (zam) { sciany_++; return; } if (glosy[q] < 4) { dziury++; return; } if (!byly[q]) { byly[q] = 1; stos[ns++] = q; } };
      while (ns) { const g = stos[--ns], x = g % nx, y = ((g / nx) | 0) % ny, z = (g / sz) | 0; kol.push(g); if (x > 0) idz(g - 1, zamkniete[g - 1] & 1); if (x < nx - 1) idz(g + 1, zamkniete[g] & 1); if (y > 0) idz(g - sy, zamkniete[g - sy] & 2); if (y < ny - 1) idz(g + sy, zamkniete[g] & 2); if (z > 0) idz(g - sz, zamkniete[g - sz] & 4 || z <= kPod); if (z < nz - 1) idz(g + sz, zamkniete[g] & 4); }
      if (dziury > 1.5 * sciany_) for (const g of kol) glosy[g] = 0;
    }
  }
  if (pelne) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { const y = od[1] + j * h, z = od[2] + k * h; for (const p of pelne) { if (!(y > p[0] && z > p[1] && y < p[2] && z < p[3])) continue; const a = p.length > 4 ? Math.max(0, Math.ceil((p[4] - od[0]) / h)) : 0, b = p.length > 4 ? Math.min(nx, Math.floor((p[5] - od[0]) / h) + 1) : nx; if (b > a) glosy.fill(6, sy * j + sz * k + a, sy * j + sz * k + b); } }
  // ── Zalewanie wolnego miejsca ──
  const wolne = new Uint8Array(N), x0g = granica ? Math.ceil((granica[0] - od[0]) / h - 1e-6) : 0, x1g = granica ? Math.floor((granica[1] - od[0]) / h + 1e-6) : nx - 1;
  const pelny = (i) => glosy[i] >= 4, wrzuc = (i) => { if (!wolne[i] && !pelny(i)) { wolne[i] = 1; stos[ns++] = i; } };
  const rozlej = () => {
    while (ns) {
      const g = stos[--ns], x = g % nx, y = ((g / nx) | 0) % ny, z = (g / sz) | 0;
      if (x > x0g && !(zamkniete[g - 1] & 1)) wrzuc(g - 1); if (x < x1g && !(zamkniete[g] & 1)) wrzuc(g + 1);
      if (y > 0 && !(zamkniete[g - sy] & 2)) wrzuc(g - sy); if (y < ny - 1 && !(zamkniete[g] & 2)) wrzuc(g + sy);
      if (z > 0 && z > kPod && !(zamkniete[g - sz] & 4)) wrzuc(g - sz); if (z < nz - 1 && !(zamkniete[g] & 4)) wrzuc(g + sz);
    }
  };
  /** Węzły, od których zaczyna się wolne miejsce: ziarna i wybrane ściany pudła. */
  const zrodla = (fn) => {
    for (const p of ziarna ?? []) fn([0, 1, 2].reduce((s, k) => s + Math.min(wym[k] - 1, Math.max(0, Math.round((p[k] - od[k]) / h))) * krok[k], 0));
    const S = sciany ?? (ziarna ? [] : ['x0', 'x1', 'y0', 'y1', 'z0', 'z1']), ma = (n, war) => war && S.includes(n);
    if (S.length) for (let k = Math.max(0, kPod); k < nz; k++) for (let j = 0; j < ny; j++) for (let i = x0g; i <= x1g; i++) if (ma('x0', i === 0) || ma('x1', i === nx - 1) || ma('y0', j === 0) || ma('y1', j === ny - 1) || ma('z0', k === 0) || ma('z1', k === nz - 1)) fn(i + sy * j + sz * k);
  };
  zrodla(wrzuc);
  rozlej();

  // ── Odległość dokładna przy ścianach ──
  const T = new Drzewo(pos, idx), D = new Float32Array(N).fill(NaN), F = new Float32Array(N).fill(NaN), nB = B[0] * B[1] * B[2], bliski = new Uint8Array(nB);
  const wezel = (bx, by, bz) => (bx + nx * (by + ny * bz)) * BL, promien = (BL / 2 * Math.sqrt(3) + 3) * h;
  const policz = (bx, by, bz) => {
    bliski[bx + B[0] * (by + B[1] * bz)] = 1; const g0 = wezel(bx, by, bz);
    for (let k = 0; k <= BL; k++) for (let j = 0; j <= BL; j++) { let gora = 1e9; for (let i = 0; i <= BL; i++) { const g = g0 + i + sy * j + sz * k; if (D[g] === D[g]) { gora = D[g] + h; continue; } const q = gora + 1e-3; D[g] = Math.sqrt(T.blisko(od[0] + (g % nx) * h, od[1] + (((g / nx) | 0) % ny) * h, od[2] + ((g / sz) | 0) * h, q * q)); gora = D[g] + h; } }
  };
  const kazdyBlok = (fn) => { for (let bz = 0; bz < B[2]; bz++) for (let by = 0; by < B[1]; by++) for (let bx = 0; bx < B[0]; bx++) fn(bx, by, bz); };
  kazdyBlok((bx, by, bz) => { const c = [bx, by, bz].map((v, k) => od[k] + (v + .5) * BL * h); if (T.blisko(c[0], c[1], c[2], promien * promien) < promien * promien) policz(bx, by, bz); });
  // ── Zakamarki: wolne, ale dalej niż 2,7 oczka od miejsc, do których prowadzi szerokie przejście ──
  let zakamarki = 0;
  if (wypelnij) {
    const szeroko = new Uint8Array(N); const PR = 1.2 * h, ok = (i) => wolne[i] && !szeroko[i] && !(D[i] < PR); ns = 0; const dodaj = (i) => { if (ok(i)) { szeroko[i] = 1; stos[ns++] = i; } };
    zrodla(ziarna ? dodaj : (g) => { if (wolne[g] && !szeroko[g]) { szeroko[g] = 1; stos[ns++] = g; } });
    while (ns) { const g = stos[--ns], x = g % nx, y = ((g / nx) | 0) % ny, z = (g / sz) | 0; if (x > x0g) dodaj(g - 1); if (x < x1g) dodaj(g + 1); if (y > 0) dodaj(g - sy); if (y < ny - 1) dodaj(g + sy); if (z > 0) dodaj(g - sz); if (z < nz - 1) dodaj(g + sz); }
    const Od = odZbioru((i) => szeroko[i], nx, ny, nz); for (let i = 0; i < N; i++) if (wolne[i] && Od[i] > 2.7) { wolne[i] = 0; zakamarki++; }
  }
  // Za `granica` ciąg dalszy daje sąsiednie przęsło: przekrój z brzegu przedłuża się aż do końca pudła.
  if (granica) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { const w = sy * j + sz * k; for (let i = 0; i < x0g; i++) wolne[w + i] = wolne[w + x0g]; for (let i = x1g + 1; i < nx; i++) wolne[w + i] = wolne[w + x1g]; }
  // ── Znak. Bryła bez dna i zatkany zakamarek mają zaślepkę, której nie ma w modelu: przy niej liczy się droga do pierwszego oczka po drugiej stronie. ──
  kazdyBlok((bx, by, bz) => { if (bliski[bx + B[0] * (by + B[1] * bz)]) return; const g0 = wezel(bx, by, bz), w = wolne[g0]; for (let k = 0; k <= BL; k++) for (let j = 0; j <= BL; j++) for (let i = 0; i <= BL; i++) if (wolne[g0 + i + sy * j + sz * k] !== w) { policz(bx, by, bz); return; } });
  const W = odZbioru((i) => wolne[i], nx, ny, nz), Wp = odZbioru((i) => !wolne[i], nx, ny, nz);
  const zeZnakiem = (g, d) => { if (wolne[g]) return d <= Wp[g] * h ? d : (Wp[g] - .5) * h; const w = W[g] * h; return -(d > w ? w - .5 * h : d < w - 1.75 * h ? w - .9 * h : Math.max(d, .02 * h)); };
  for (let i = 0; i < N; i++) if (D[i] === D[i]) F[i] = zeZnakiem(i, D[i]);

  // ── Cienkie płyty i krawędzie ──
  // Próbki powierzchni co pół oczka. `cienka` — za licem nie ma bryły grubej na 3/4 oczka: płyta dostaje rdzeń (odległość − `grubosc`). Na zwykłych
  // ścianach oczka zaokrąglają wypukłe krawędzie: rogi schodzą o tyle, ile brakuje, więc pole na samej powierzchni nigdzie nie jest dodatnie.
  const probki = (fn) => { for (let t = 0; t < idx.length; t += 3) { const p = idx[t] * 3, q = idx[t + 1] * 3, r = idx[t + 2] * 3, abx = pos[q] - pos[p], aby = pos[q + 1] - pos[p + 1], abz = pos[q + 2] - pos[p + 2], acx = pos[r] - pos[p], acy = pos[r + 1] - pos[p + 1], acz = pos[r + 2] - pos[p + 2], c = Math.hypot(acx - abx, acy - aby, acz - abz), n = Math.max(1, Math.ceil(Math.max(Math.hypot(abx, aby, abz), Math.hypot(acx, acy, acz), c) / (.5 * h)));
    let mx = aby * acz - abz * acy, my = abz * acx - abx * acz, mz = abx * acy - aby * acx; const l = Math.hypot(mx, my, mz); if (l < 1e-9) continue; mx /= l; my /= l; mz /= l;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n; fn(pos[p] + abx * u + acx * v, pos[p + 1] + aby * u + acy * v, pos[p + 2] + abz * u + acz * v, mx, my, mz); } } };
  let U = 0, V = 0, WW = 0; const komorka = (x, y, z) => { const a = (x - od[0]) / h, b = (y - od[1]) / h, c = (z - od[2]) / h, i = Math.min(nx - 2, Math.max(0, a | 0)), j = Math.min(ny - 2, Math.max(0, b | 0)), k = Math.min(nz - 2, Math.max(0, c | 0)); U = Math.min(1, Math.max(0, a - i)); V = Math.min(1, Math.max(0, b - j)); WW = Math.min(1, Math.max(0, c - k)); return i + sy * j + sz * k; };
  const wartosc = (T_, g) => ((T_[g] * (1 - U) + T_[g + 1] * U) * (1 - V) + (T_[g + sy] * (1 - U) + T_[g + sy + 1] * U) * V) * (1 - WW) + ((T_[g + sz] * (1 - U) + T_[g + sz + 1] * U) * (1 - V) + (T_[g + sz + sy] * (1 - U) + T_[g + sz + sy + 1] * U) * V) * WW;
  const cienka = new Uint8Array(N), brak = new Float32Array(N); let razem = 0, cienkich = 0;
  const kon = [0, 1, 2].map((k) => od[k] + B[k] * BL * h), pozaGranica = (x, y, z) => (granica !== null && (x < granica[0] || x > granica[1])) || x < od[0] || y < od[1] || z < od[2] || x > kon[0] || y > kon[1] || z > kon[2];
  probki((x, y, z, mx, my, mz) => {
    if (pozaGranica(x, y, z)) return; razem++; const g = komorka(x, y, z), f = wartosc(F, g); if (cienka[g]) { cienkich++; return; }
    const tyl = wartosc(F, komorka(x - mx * .75 * h, y - my * .75 * h, z - mz * .75 * h));      // NaN nie zdarza się: 3/4 oczka od ściany jest w policzonym pasie
    if (tyl > -.25 * h) { cienka[g] = 1; cienkich++; } else if (f > .03 * h && f > brak[g]) brak[g] = f;
  });
  const E = new Float32Array(N); for (let g = 0; g < N; g++) if (brak[g] > 0) for (let m = 0; m < 8; m++) { const i = g + (m & 1) + (m & 2 ? sy : 0) + (m & 4 ? sz : 0); if (brak[g] > E[i]) E[i] = brak[g]; }
  for (let g = 0; g < N; g++) if (E[g] > 0) F[g] -= E[g];
  for (let g = 0; g < N; g++) if (cienka[g]) for (let m = 0; m < 8; m++) { const i = g + (m & 1) + (m & 2 ? sy : 0) + (m & 4 ? sz : 0); if (D[i] === D[i]) F[i] = Math.min(F[i], D[i] - grubosc); }
  // Pręt i brzeg płyty w środku oczka mają rogi dalej niż pół oczka: schodzą o resztę.
  brak.fill(0); probki((x, y, z) => { if (pozaGranica(x, y, z)) return; const g = komorka(x, y, z), f = wartosc(F, g) + (cienka[g] ? 1.5 : 0); if (f > brak[g]) brak[g] = f; });
  E.fill(0); for (let g = 0; g < N; g++) if (brak[g] > 0) for (let m = 0; m < 8; m++) { const i = g + (m & 1) + (m & 2 ? sy : 0) + (m & 4 ? sz : 0); if (brak[g] > E[i]) E[i] = brak[g]; }
  for (let g = 0; g < N; g++) if (E[g] > 0) F[g] -= E[g];
  // Kontrola: ile powierzchni zostało nad zerem i o ile metrów pole zaniża odległość 6…60 m przed ścianą (ujemne: zawyża).
  let gubi = 0, najgorzej = -1e9, nr = 0; const bledy = [];
  probki((x, y, z, mx, my, mz) => {
    if (pozaGranica(x, y, z)) return; const g = komorka(x, y, z), f = wartosc(F, g); if (f > .05 * h) gubi++; if (f > najgorzej) najgorzej = f; if (nr++ % 211) return;
    const o = 6 + (nr * 7919 % 540) / 10, q = komorka(x + mx * o, y + my * o, z + mz * o); if (!wolne[q] || pozaGranica(x + mx * o, y + my * o, z + mz * o)) return; const X = x + mx * o, Y = y + my * o, Z = z + mz * o, d = Math.sqrt(T.blisko(X, Y, Z, 1e6)), e = wartosc(F, q); if (e === e && d > 4) bledy.push(d - e);
  });
  bledy.sort((a, b) => a - b); const kwantyl = (q) => (bledy.length ? +bledy[Math.min(bledy.length - 1, (q * bledy.length) | 0)].toFixed(1) : 0);

  // ── Cegły ──
  const [bx, by, bz] = B, mx = bx + 1, my = by + 1, mz = bz + 1, zgrubne = new Int8Array(mx * my * mz), adres = new Int32Array(nB).fill(-1), spis = new Map(), kawalki = [];
  for (let k = 0; k < mz; k++) for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) {
    const g = wezel(i, j, k); let f = F[g]; if (f !== f) { const d = Math.sqrt(T.blisko(od[0] + i * BL * h, od[1] + j * BL * h, od[2] + k * BL * h, 420 * 420)); f = Math.max(-420, zeZnakiem(g, d)); }
    zgrubne[i + mx * (j + my * k)] = kodOdleglosci(f);
  }
  // Blok, w którym rogi się mylą, dostaje najrzadszą cegłę, która mieści się w tolerancji: 2, 4 albo 8 oczek na bok.
  const ponad = Math.max(1.5, .12 * h), ponizej = blad, tyle = new Float64Array(BOK), R = new Float64Array(CEGLA); let bajtow = 0; const ileRodzaju = [0, 0, 0];
  const pasuje = (V, m, g0) => {      // V — wartości (m + 1)³ → czy interpolacja zgadza się w każdym oczku bloku
    const sk = m / BL, w = m + 1, ww = w * w;
    for (let c = 0; c <= BL; c++) { const cc = c * sk, kc = Math.min(m - 1, cc | 0), fc = cc - kc; for (let b = 0; b <= BL; b++) { const bb = b * sk, kb = Math.min(m - 1, bb | 0), fb = bb - kb, o = kb * w + kc * ww; for (let q = 0; q < w; q++) tyle[q] = (V[o + q] * (1 - fb) + V[o + w + q] * fb) * (1 - fc) + (V[o + ww + q] * (1 - fb) + V[o + ww + w + q] * fb) * fc;
      for (let a = 0; a <= BL; a++) { const aa = a * sk, ka = Math.min(m - 1, aa | 0), fa = aa - ka, z = tyle[ka] * (1 - fa) + tyle[ka + 1] * fa, f = F[g0 + a + sy * b + sz * c]; if (f < -2 * h ? z > -h : f < -.5 && z > 0 || z - f > ponad || f - z > ponizej + (f > 0 ? .12 : .3) * Math.abs(f)) return false; } } }
    return true;
  };
  for (let k = 0; k < bz; k++) for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) {
    const nr = i + bx * (j + by * k), r = i + mx * (j + my * k), g0 = wezel(i, j, k); [0, 1, mx, mx + 1, mx * my, mx * my + 1, mx * my + mx, mx * my + mx + 1].forEach((q, n) => { R[n] = LICZBY[zgrubne[r + q] + 128]; });
    if (!bliski[nr]) {      // daleko od ścian: odległość jest wypukła, więc środek dużego bloku bywa bliżej ściany, niż mówią rogi
      if (!wolne[g0] || Math.min(...R.subarray(0, 8)) > 390) continue; let zle = false; const C = new Int8Array(27);
      for (let c = 0, n = 0; c < 3; c++) for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++, n++) {
        const u = a / 2, v = b / 2, w = c / 2, z = ((R[0] * (1 - u) + R[1] * u) * (1 - v) + (R[2] * (1 - u) + R[3] * u) * v) * (1 - w) + ((R[4] * (1 - u) + R[5] * u) * (1 - v) + (R[6] * (1 - u) + R[7] * u) * v) * w, f = Math.min(400, zeZnakiem(g0 + (a + sy * b + sz * c) * BL / 2, Math.sqrt(T.blisko(od[0] + (i + u) * BL * h, od[1] + (j + v) * BL * h, od[2] + (k + w) * BL * h, (z + 1) * (z + 1))))); C[n] = kodOdleglosci(f); if (z - f > 4) zle = true;
      }
      if (zle) { const klucz = Buffer.from(C.buffer).toString('latin1'); let q = spis.get(klucz); if (q === undefined) { q = bajtow * 4; bajtow += 27; kawalki.push(C); spis.set(klucz, q); ileRodzaju[0]++; } adres[nr] = q; }
      continue;
    }
    if (pasuje(R, 1, g0)) continue;
    for (let t = 0; t < 3; t++) {
      const m = 2 << t, w = m + 1, sk = BL / m, C = new Int8Array(w * w * w); for (let c = 0, n = 0; c <= m; c++) for (let b = 0; b <= m; b++) for (let a = 0; a <= m; a++, n++) { C[n] = kodOdleglosci(F[g0 + a * sk + sy * b * sk + sz * c * sk]); R[n] = LICZBY[C[n] + 128]; }
      if (t < 2 && !pasuje(R, m, g0)) continue;
      const klucz = Buffer.from(C.buffer).toString('latin1'); let q = spis.get(klucz); if (q === undefined) { q = bajtow * 4 + t; bajtow += C.length; kawalki.push(C); spis.set(klucz, q); ileRodzaju[t]++; } adres[nr] = q; break;
    }
  }
  const cegly = new Int8Array(bajtow); { let o = 0; for (const C of kawalki) { cegly.set(C, o); o += C.length; } }
  let uzyte = 0; for (const a of adres) if (a >= 0) uzyte++;
  return { oczko: h, od, bloki: B, zgrubne, adres, cegly, raport: { trojkaty: idx.length / 3, wezly: N, cegiel: ileRodzaju, bajtow, uzyte, blokow: nB, probek: razem, cienkich, gubi, najgorzej: +najgorzej.toFixed(1), zaniza: [kwantyl(.0005), kwantyl(.5), kwantyl(.95), kwantyl(.999)], zakamarki, ms: Date.now() - t0 } };
}
