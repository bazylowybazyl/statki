// BUFOR BRYŁ MIASTA (czysty, bez three): siatki pojęć ze scen Blendera (`scripts/blender/miasto_wojskowe`) liczone w grze. Osie modelu: x, y w poziomie, z w górę [m].
// Wierzchołek niesie tworzywo z tabeli `TW`, a przy elewacjach miejsce (u wzdłuż ściany, v w górę), z którego piksel rysuje piętra i okna.
const { PI, cos, sin, sqrt, max, min, abs, floor, round } = Math;

/** Tworzywa: [barwa liniowa, chropowatość, światło własne]. Numer to miejsce na liście. Białe okładziny i granat są te same co na biurach z Blendera. */
const T = {
  BIEL: [[.715, .680, .625], .45], BIEL_C: [[.40, .385, .355], .5], GRANAT: [[.050, .082, .150], .4], GRAFIT: [[.060, .064, .072], .6], STAL: [[.21, .215, .225], .45], MINIA: [[.33, .125, .062], .6], ZOLTY: [[.72, .40, .06], .45],
  OGROD: [[.075, .135, .045], .95], POSADZKA: [[.205, .208, .215], .7], BETON: [[.30, .298, .290], .75], BLACHA: [[.25, .255, .265], .5], CEGLA: [[.36, .115, .060], .55], KREDA: [[.62, .60, .55], .5], MIOD: [[.52, .27, .055], .5], PETROL: [[.025, .150, .170], .45],
  SZKLO: [[.030, .055, .065], .12], ASFALT: [[.050, .051, .054], .85], WODA: [[.010, .035, .042], .06], DNO: [[.115, .112, .106], .8],
  CIEPLA: [[1, .76, .48], .5, 1.1], ZLOTO: [[1, .68, .30], .5, 2.2], TURKUS: [[.10, .74, .86], .5, 2.0], ROBOCZA: [[.84, .93, 1], .5, 3.2], CZERWONA: [[1, .05, .02], .5, 3.4], ZIELONA: [[.10, 1, .35], .5, 2.4], BRAMA: [[1, .80, .55], .6, .75],
  // Powierzchnie z miejscem (u, v): elewacja wieży, elewacja techniczna, gładka skorupa ze spoinami.
  FASADA: [[.68, .65, .60], .4, 0, 1], TECHNIKA: [[.115, .120, .130], .6, 0, 1], SKORUPA: [[.74, .705, .65], .3, 0, 1], KOPULA: [[.05, .07, .08], .1, 0, 1]
};
export const TWORZYWA_MIASTA = Object.freeze(Object.entries(T).map(([nazwa, [barwa, szorst, moc = 0, uv = 0]]) => Object.freeze({ nazwa, barwa, szorst, moc, uv: !!uv })));
export const TW = Object.freeze(Object.fromEntries(TWORZYWA_MIASTA.map((t, i) => [t.nazwa, i])));

export class Bufor {
  constructor() { this.p = []; this.n = []; this.m = []; this.uv = []; this.idx = []; }
  get ile() { return this.m.length; }
  wierz(x, y, z, a, b, c, m, u = 0, v = 0) { this.p.push(x, y, z); this.n.push(a, b, c); this.m.push(m); this.uv.push(u, v); return this.m.length - 1; }
  /** Czworokąt a-b-c-d przeciwnie do zegara, patrząc z zewnątrz. */
  czw(a, b, c, d, m, ua = null) {
    let x = (c[1] - a[1]) * (d[2] - b[2]) - (c[2] - a[2]) * (d[1] - b[1]), y = (c[2] - a[2]) * (d[0] - b[0]) - (c[0] - a[0]) * (d[2] - b[2]), z = (c[0] - a[0]) * (d[1] - b[1]) - (c[1] - a[1]) * (d[0] - b[0]); const l = sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
    const o = this.ile; [a, b, c, d].forEach((q, i) => this.wierz(q[0], q[1], q[2], x, y, z, m, ua ? ua[i][0] : 0, ua ? ua[i][1] : 0)); this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  pudlo(x0, x1, y0, y1, z0, z1, m, spod = false) {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; const p = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0];
    this.czw(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), m); this.czw(p(1, 1, 0), p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), m); this.czw(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), m); this.czw(p(0, 1, 0), p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), m); this.czw(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), m); if (spod) this.czw(p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), p(0, 0, 0), m);
  }
  /** Siatka punktów rz × kol (P[i][j]) z wygładzoną normalną. `uv(i, j)` → [u, v]; `m` — numer albo funkcja kolumny. Normalna patrzy tam, gdzie (∂j × ∂i), z `odwroc` przeciwnie. */
  siec(P, m, { uv = null, odwroc = false, ostro = false } = {}) {
    const a = P.length, b = P[0].length; if (ostro || typeof m === 'function') { for (let i = 0; i + 1 < a; i++) for (let j = 0; j + 1 < b; j++) { const w = [P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]], u = uv && [uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)], q = typeof m === 'function' ? m(j, i) : m; if (q < 0) continue; if (odwroc) this.czw(w[3], w[2], w[1], w[0], q, u && u.reverse()); else this.czw(...w, q, u); } return; }
    const o = this.ile, zn = odwroc ? -1 : 1; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { let l = P[i][max(0, j - 1)], r = P[i][min(b - 1, j + 1)]; if (abs(l[0] - r[0]) + abs(l[1] - r[1]) + abs(l[2] - r[2]) < 1e-6) { const k = i ? i - 1 : min(1, a - 1); l = P[k][max(0, j - 1)]; r = P[k][min(b - 1, j + 1)]; }      /* wierzchołek stożka */ const d = P[max(0, i - 1)][j], g = P[min(a - 1, i + 1)][j], ax = r[0] - l[0], ay = r[1] - l[1], az = r[2] - l[2], bx = g[0] - d[0], by = g[1] - d[1], bz = g[2] - d[2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const L = (sqrt(x * x + y * y + z * z) || 1) * zn, q = uv ? uv(i, j) : [0, 0]; this.wierz(...P[i][j], x / L, y / L, z / L, m, q[0], q[1]); }
    for (let i = 0; i + 1 < a; i++) for (let j = 0; j + 1 < b; j++) { const k = o + i * b + j; if (odwroc) this.idx.push(k, k + b + 1, k + 1, k, k + b, k + b + 1); else this.idx.push(k, k + 1, k + b + 1, k, k + b + 1, k + b); }
  }
  /** Rura po łamanej, promień stały albo tablica. */
  rura(P, r, m, n = 6) {
    const k = P.length, w = []; let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < k; i++) {
      const a = P[max(0, i - 1)], b = P[min(k - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l;
      if (!i) { if (abs(tz) < .9) { nx = ty; ny = -tx; nz = 0; } else { nx = 1; ny = 0; nz = 0; } } const d = nx * tx + ny * ty + nz * tz; nx -= tx * d; ny -= ty * d; nz -= tz * d; const q = sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= q; ny /= q; nz /= q; const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx, R = typeof r === 'number' ? r : r[i], rz = []; for (let j = 0; j <= n; j++) { const f = j / n * 2 * PI + PI / n, c = cos(f) * R, s = sin(f) * R; rz.push([P[i][0] + nx * c + bx * s, P[i][1] + ny * c + by * s, P[i][2] + nz * c + bz * s]); } w.push(rz);
    }
    this.siec(w, m, { odwroc: false, ostro: n < 5 });
  }
  bel(a, b, w, m, n = 4) { this.rura([a, b], w / 2 * (n < 5 ? 1.414 : 1), m, n); }
  /** Bryła obrotowa wokół osi z w (x, y): profil [(r, z)…] od dołu, `m` numer albo lista na odcinek. `os` = 'x' kładzie oś wzdłuż x. */
  toczenie(x, y, z, prof, m, n = 24, os = 'z') {
    for (let k = 0; k + 1 < prof.length; k++) { const q = typeof m === 'number' ? m : m[k], P = [prof[k], prof[k + 1]].map(([r, h]) => Array.from({ length: n + 1 }, (_, j) => { const f = j / n * 2 * PI, a = cos(f) * r, b = sin(f) * r; return os === 'z' ? [x + a, y + b, z + h] : [x + h, y + a, z + b]; })); this.siec(P, q); }
  }
  /** Profil [(wysunięcie, wysokość)…] prowadzony po obrysie zamkniętym (przeciw zegarowi). `m` — numer albo lista na odcinek profilu. */
  pas(obrys, prof, m, { u0 = 0, v0 = 0 } = {}) {
    const L = zNormalnymi(obrys); for (let k = 0; k + 1 < prof.length; k++) { const q = typeof m === 'number' ? m : m[k], [o0, h0] = prof[k], [o1, h1] = prof[k + 1], g = (o, h) => L.map((p) => [p[0] + p[2] * o, p[1] + p[3] * o, h]); this.siec([g(o0, h0), g(o1, h1)], q, { uv: (i, j) => [L[j][4] + u0, (i ? h1 : h0) - v0], ostro: true }); }
  }
  /** Ściana między dwoma obrysami o tej samej liczbie punktów. */
  sciana(dol, gora, h0, h1, m, u0 = 0, v0 = h0, v1 = h1) { const a = zNormalnymi(dol), b = zNormalnymi(gora); this.siec([a.map((p) => [p[0], p[1], h0]), b.map((p) => [p[0], p[1], h1])], m, { uv: (i, j) => [a[j][4] + u0, i ? v1 : v0] }); }
  /** Płaski dach (`dol`: spód) z wielokąta bez dziur. */
  pokrywa(obrys, h, m, dol = false) { const o = this.ile; for (const [x, y] of obrys) this.wierz(x, y, h, 0, 0, dol ? -1 : 1, m, x, y); for (const [a, b, c] of trojkaty(obrys)) if (dol) this.idx.push(o + a, o + c, o + b); else this.idx.push(o + a, o + b, o + c); }
  /** Dokłada inny bufor przesunięty, obrócony o `kat` i powiększony. */
  dodaj(B, x = 0, y = 0, z = 0, kat = 0, skala = 1) { const c = cos(kat), s = sin(kat), o = this.ile; for (let i = 0; i < B.ile; i++) { const a = B.p[3 * i] * skala, b = B.p[3 * i + 1] * skala, n = B.n[3 * i], q = B.n[3 * i + 1]; this.wierz(x + a * c - b * s, y + a * s + b * c, z + B.p[3 * i + 2] * skala, n * c - q * s, n * s + q * c, B.n[3 * i + 2], B.m[i], B.uv[2 * i], B.uv[2 * i + 1]); } for (const i of B.idx) this.idx.push(o + i); }
}

/** Obrys zamknięty → [[x, y, nx, ny, droga]…] z powtórzonym pierwszym punktem; normalna na zewnątrz z poprawką naroża. */
export function zNormalnymi(p) {
  const n = p.length, e = p.map((a, i) => { const b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = max(1e-6, sqrt(dx * dx + dy * dy)); return [dy / l, -dx / l, l]; }), w = []; let u = 0;
  for (let i = 0; i <= n; i++) { const a = e[(i + n - 1) % n], b = e[i % n], q = p[i % n]; let x = a[0] + b[0], y = a[1] + b[1]; const l = sqrt(x * x + y * y) || 1; x /= l; y /= l; const k = 1 / max(.45, x * b[0] + y * b[1]); w.push([q[0], q[1], x * k, y * k, u]); u += e[i % n][2]; }
  return w;
}
/** Podział wielokąta prostego na trójkąty: odcinanie uszu. */
export function trojkaty(p) {
  const n = p.length, L = Array.from({ length: n }, (_, i) => i), w = [], pole = (a, b, c) => (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]);
  let bez = 0, i = 0; while (L.length > 3 && bez <= L.length) {
    const k = L.length, a = L[(i + k - 1) % k], b = L[i % k], c = L[(i + 1) % k]; let ucho = pole(a, b, c) > 1e-9; if (ucho) for (const q of L) if (q !== a && q !== b && q !== c && pole(a, b, q) > 0 && pole(b, c, q) > 0 && pole(c, a, q) > 0) { ucho = false; break; }
    if (ucho || bez === k) { if (ucho) w.push([a, b, c]); L.splice(i % k, 1); bez = 0; } else { i++; bez++; } if (i >= L.length) i = 0;
  }
  if (L.length === 3) w.push([L[0], L[1], L[2]]); return w;
}

/** Zaokrąglony prostokąt o półbokach a, b. */
export function prostokat(a, b, r, n = 6, x = 0, y = 0) { r = min(r, a * .98, b * .98); const w = []; for (const [k, sx, sy] of [[0, 1, 1], [PI / 2, -1, 1], [PI, -1, -1], [3 * PI / 2, 1, -1]]) for (let i = 0; i <= n; i++) { const f = i / n * PI / 2 + k; w.push([x + sx * (a - r) + r * cos(f), y + sy * (b - r) + r * sin(f)]); } return w; }
/** Dwa łuki spotykające się w ostrych końcach na osi x. */
export function soczewka(a, b, n = 14) { const w = []; for (let i = 0; i < n - 1; i++) { const t = -1 + 2 * i / (n - 1); w.push([a * t, -b * (1 - abs(t) ** 2.2)]); } for (let i = 0; i < n - 1; i++) { const t = 1 - 2 * i / (n - 1); w.push([a * t, b * (1 - abs(t) ** 2.2)]); } return w; }
export const obroc = (p, k, x = 0, y = 0) => { const c = cos(k), s = sin(k); return p.map((q) => [q[0] * c - q[1] * s + x, q[0] * s + q[1] * c + y]); };
/** Gładka krzywa przez punkty (Catmull i Rom), n punktów. */
export function krzywa(P, n) { const m = P.length - 1, w = []; for (let i = 0; i < n; i++) { const t = i / (n - 1) * m, k = min(m - 1, floor(t)), u = t - k, g = (j) => P[max(0, min(m, j))], a = g(k - 1), b = g(k), c = g(k + 1), d = g(k + 2); w.push(b.map((v, q) => .5 * (2 * v + (c[q] - a[q]) * u + (2 * a[q] - 5 * v + 4 * c[q] - d[q]) * u * u + (3 * v - a[q] - 3 * c[q] + d[q]) * u * u * u))); } return w; }
export { round };
