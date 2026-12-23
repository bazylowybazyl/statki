// Kwartały ruin z ziarna: żelbetowe szkielety ze stropami, słupami, trzonem i schodami, elewacje brakujące całymi przęsłami
// i kondygnacjami, usypiska gruzu z płyt. Czysty moduł (liczy go worker `kwartaly.worker.js`), bez three i strony.
//
// Bryła to lista czworokątów. Czworokąt = SLOW słów u32: cztery rogi po dwa słowa (x, y: i16 · 1/256 m; z: u16 · 1/64 m od −40 m,
// AO: u8), potem normalna i8 × 3 z rodzajem i słowo budynku (środek x, y [m] i8, numer, parametr). Każdy poziom szczegółu
// zajmuje całe paczki po PACZKA czworokątów, więc całe miasto rysuje się jednym wywołaniem (`miasto3D.js`).
export const PACZKA = 64, SLOW = 10, POZIOMOW = 4, SPOD = 40;
export const R = Object.freeze({ SCIANA: 0, PODLOGA: 1, STROP: 2, SLUP: 3, TRZON: 4, USYP: 5, PLYTA: 6, STAL: 7, SZYBA: 8, FASADA: 9, SZKIELET: 10, DACH: 11, JEZDNIA: 12 });
const H = 3.8;

export function losowe(ziarno) {
  let s = (ziarno * 2654435761 + 97) >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const kosc = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function szum(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return (kosc(i, j, z) * (1 - u) + kosc(i + 1, j, z) * u) * (1 - v) + (kosc(i, j + 1, z) * (1 - u) + kosc(i + 1, j + 1, z) * u) * v;
}
const zakres = (x, a, b) => Math.min(b, Math.max(a, x));
const gladko = (a, b, x) => { const t = zakres((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Zbieracz czworokątów w układzie kwartału [m]. `T` — przekształcenie bieżącego budynku (pochylenie) albo null. */
class Sciany {
  constructor() { this.b = new Uint32Array(1 << 18); this.n = 0; this.T = null; this.cx = this.cy = this.nr = 0; this.par = 0; }
  /** Rogi po kolei, AO jedna liczba albo cztery 0…1. */
  q(a, b, c, d, rodzaj, ao = 1, par = this.par) {
    if ((this.n + 1) * SLOW > this.b.length) { const w = new Uint32Array(this.b.length * 2); w.set(this.b); this.b = w; }
    const p = this.T ? [this.T(a), this.T(b), this.T(c), this.T(d)] : [a, b, c, d];
    const ux = p[2][0] - p[0][0], uy = p[2][1] - p[0][1], uz = p[2][2] - p[0][2], wx = p[3][0] - p[1][0], wy = p[3][1] - p[1][1], wz = p[3][2] - p[1][2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-6) return this;
    nx /= l; ny /= l; nz /= l;
    let o = this.n++ * SLOW;
    for (let i = 0; i < 4; i++) {
      const v = p[i], t = typeof ao === 'number' ? ao : ao[i];
      this.b[o++] = (Math.round(zakres(v[0], -127, 127) * 256) & 0xffff) | ((Math.round(zakres(v[1], -127, 127) * 256) & 0xffff) << 16);
      this.b[o++] = Math.round(zakres(v[2] + SPOD, 0, 1023) * 64) | (Math.round(zakres(t, 0, 1) * 255) << 16);
    }
    this.b[o++] = (Math.round(nx * 127) & 255) | ((Math.round(ny * 127) & 255) << 8) | ((Math.round(nz * 127) & 255) << 16) | (rodzaj << 24);
    this.b[o] = (Math.round(this.cx) & 255) | ((Math.round(this.cy) & 255) << 8) | (this.nr << 16) | (Math.round(zakres(par, 0, 1) * 255) << 24);
    return this;
  }
  poziom(x0, y0, x1, y1, z, rodzaj, ao = 1, par) { return this.q([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], rodzaj, ao, par); }
  spod(x0, y0, x1, y1, z, rodzaj, ao = 1) { return this.q([x0, y1, z], [x1, y1, z], [x1, y0, z], [x0, y0, z], rodzaj, ao); }
  /** Pionowy czworokąt nad odcinkiem; bryła leży po lewej stronie kierunku (x0, y0) → (x1, y1). */
  pion(x0, y0, x1, y1, z0, z1, rodzaj, ao0 = 1, ao1 = ao0, par) { return this.q([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1], rodzaj, [ao0, ao0, ao1, ao1], par); }
  slup(x, y, r, z0, z1, ao0, ao1) {
    this.pion(x - r, y - r, x + r, y - r, z0, z1, R.SLUP, ao0, ao1); this.pion(x + r, y - r, x + r, y + r, z0, z1, R.SLUP, ao0, ao1);
    this.pion(x + r, y + r, x - r, y + r, z0, z1, R.SLUP, ao0, ao1); return this.pion(x - r, y + r, x - r, y - r, z0, z1, R.SLUP, ao0, ao1);
  }
  /** Przechylona płyta gruzu: środek, połowy boków, osie z kursu i dwóch pochyleń. Bez spodu. */
  plyta(x, y, z, a, b, c, kurs, px, py, rodzaj, ao) {
    const ck = Math.cos(kurs), sk = Math.sin(kurs), cx = Math.cos(px), sx = Math.sin(px), cy = Math.cos(py), sy = Math.sin(py);
    const X = [ck * cx, sk * cx, sx], Y = [-sk * cy - ck * sx * sy, ck * cy - sk * sx * sy, cx * sy], Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
    const p = (u, v, w) => [x + X[0] * u + Y[0] * v + Z[0] * w, y + X[1] * u + Y[1] * v + Z[1] * w, z + X[2] * u + Y[2] * v + Z[2] * w];
    this.q(p(-a, -b, c), p(a, -b, c), p(a, b, c), p(-a, b, c), rodzaj, ao);
    this.q(p(-a, -b, -c), p(a, -b, -c), p(a, -b, c), p(-a, -b, c), R.SLUP, ao * 0.8); this.q(p(a, -b, -c), p(a, b, -c), p(a, b, c), p(a, -b, c), R.SLUP, ao * 0.8);
    this.q(p(a, b, -c), p(-a, b, -c), p(-a, b, c), p(a, b, c), R.SLUP, ao * 0.8); return this.q(p(-a, b, -c), p(-a, -b, -c), p(-a, -b, c), p(-a, b, c), R.SLUP, ao * 0.8);
  }
  pret(a, b, r, ao = 0.8) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / l * r, ny = dx / l * r; return this.q([a[0] - nx, a[1] - ny, a[2]], [a[0] + nx, a[1] + ny, a[2]], [b[0] + nx, b[1] + ny, b[2]], [b[0] - nx, b[1] - ny, b[2]], R.STAL, ao); }
}

// ── Uszkodzenia ──────────────────────────────────────────────────────────────────────────────────────────────
/** Ile kondygnacji zostało w każdym polu, gdzie stoi elewacja i gdzie brakuje stropu. */
function zniszcz(o, los) {
  const { nx, ny, nz, typ, zn } = o, Hp = new Int16Array(nx * ny), k = los() * Math.PI * 2, gx = Math.cos(k), gy = Math.sin(k);
  const baza = typ === 'zlamany' ? 0.34 + 0.34 * los() : 1, wyg = 0.7 + los() * 0.9, rog = los() * 4 | 0, ile = typ === 'caly' ? 0.25 + 0.6 * los() : 0.2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const u = nx > 1 ? i / (nx - 1) - 0.5 : 0, v = ny > 1 ? j / (ny - 1) - 0.5 : 0, s = szum(i * 0.55 + 3, j * 0.55, zn), d = szum(i * 1.7, j * 1.7, zn + 5);
    let f = 1;
    if (typ === 'przewrocony') f = 1;
    else if (typ === 'zlamany') f = baza + (u * gx + v * gy) * 0.36 + (s - 0.5) * 0.26;
    else if (typ === 'skos') f = 1.02 - Math.pow(zakres(u * gx + v * gy + 0.5 + (s - 0.5) * 0.3, 0, 1), wyg) * 0.92;
    else {
      const ru = rog & 1 ? 0.5 - u : 0.5 + u, rv = rog & 2 ? 0.5 - v : 0.5 + v;
      f = 1 - Math.max(0, 1 - (ru + rv) * 1.45) * ile * 1.9;
    }
    Hp[j * nx + i] = zakres(Math.round(f * nz - d * (typ === 'caly' ? 1.6 : 3.2)), 0, nz);
  }
  const prog = typ === 'caly' ? 0.4 + 0.18 * los() : 0.52 + 0.2 * los(), rytm = los() < 0.5 ? 3 : 2;
  const pole = (i, j) => i < 0 || j < 0 || i >= nx || j >= ny ? 0 : Hp[j * nx + i];
  // Elewacja odpada pasami: w pionie całymi przęsłami, w poziomie po kilka kondygnacji.
  const fasada = (bok, n, z, top) => z < top - 1 && szum(n / 2.6, Math.floor(z / rytm) * 0.62, zn + 11 + bok) * 0.62 + szum(n * 0.9 + 9, 0.5, zn + 21 + bok) * 0.5 > prog;
  const strop = (i, j, z) => z <= pole(i, j) && !(z > 1 && z < pole(i, j) && kosc(i, j + (z >> 2) * 31, zn + 40) < 0.035);
  return { pole, fasada, strop, max: Hp.reduce((a, b) => Math.max(a, b), 0) };
}

// ── Budynek ──────────────────────────────────────────────────────────────────────────────────────────────────
const BOKI = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** o: { x, y — narożnik, nx, ny, bx, by — przęsła, nz, typ, zn, nr }. */
function budynek(S, o, lod) {
  const los = losowe(o.zn), { x, y, nx, ny, bx, by } = o, D = zniszcz(o, los), { pole, fasada, strop } = D;
  const W = nx * bx, L = ny * by, X = i => x + i * bx, Y = j => y + j * by;
  S.cx = x + W / 2; S.cy = y + L / 2; S.nr = o.nr; S.par = o.hala ? 1 : 0;
  S.T = null;
  if (o.typ === 'przewrocony') {
    // Wieżowiec leży wzdłuż kwartału: obrót o blisko kąt prosty wokół dolnej krawędzi, ku środkowi.
    const kier = x + W / 2 < 0 ? 1 : -1, px = kier > 0 ? x + W : x, a = 1.36 + 0.12 * kosc(o.zn, 5, 5), c = Math.cos(a), s = Math.sin(a), dol = -2.5;
    S.nr = 255; S.cx = S.cy = 0;
    S.T = p => { const q = (p[0] - px) * kier, z = p[2]; return [px + (q * c + z * s) * kier, p[1], z * c - q * s + dol]; };
  } else if (o.typ === 'pochylony') {
    // Cały szkielet obraca się wokół dolnej krawędzi i zapada w usypisko.
    const os = o.zn % 4, a = (0.1 + 0.13 * kosc(o.zn, 3, 3)), c = Math.cos(a), s = Math.sin(a), px = os === 0 ? x : x + W, py = os === 2 ? y : y + L;
    S.T = os < 2 ? p => { const q = (p[0] - px) * (os ? 1 : -1), z = p[2]; return [px + (q * c + z * s) * (os ? 1 : -1), p[1], z * c - q * s - 1.5]; }
      : p => { const q = (p[1] - py) * (os === 3 ? 1 : -1), z = p[2]; return [p[0], py + (q * c + z * s) * (os === 3 ? 1 : -1), z * c - q * s - 1.5]; };
  }
  const krawedz = b => b === 0 || b === 2 ? nx : ny;
  // Odcinek elewacji: bok, numer przęsła → końce (bryła po lewej stronie) i pole za nim.
  const odc = (b, n) => b === 0 ? [X(n), y, X(n + 1), y, n, 0] : b === 1 ? [x + W, Y(n), x + W, Y(n + 1), nx - 1, n] : b === 2 ? [X(n + 1), y + L, X(n), y + L, n, ny - 1] : [x, Y(n + 1), x, Y(n), 0, n];
  const mur = (b, n, z) => { const q = odc(b, n); return z < pole(q[4], q[5]) && fasada(b, n, z, pole(q[4], q[5])); };
  if (lod >= 2) { budynekZDala(S, o, D, lod, mur); S.T = null; S.par = 0; return; }

  const prosto = lod === 1, maks = D.max;
  // Światło we wnętrzu: odległość pola od najbliższej dziury w elewacji albo urwanego stropu.
  const swiatlo = z => {
    const d = new Float32Array(nx * ny).fill(9);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (pole(i, j) <= z) { d[j * nx + i] = 0; continue; }
      if ((j === 0 && !mur(0, i, z)) || (i === nx - 1 && !mur(1, j, z)) || (j === ny - 1 && !mur(2, i, z)) || (i === 0 && !mur(3, j, z))) d[j * nx + i] = 0.5;
      if (z + 1 >= pole(i, j)) d[j * nx + i] = Math.min(d[j * nx + i], 0.3);
    }
    for (let p = 0; p < 3; p++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (const [a, b] of BOKI) {
      const m = i + a, n = j + b;
      if (m >= 0 && n >= 0 && m < nx && n < ny) d[j * nx + i] = Math.min(d[j * nx + i], d[n * nx + m] + 1);
    }
    return d;
  };
  const wag = d => 0.16 + 0.74 * Math.exp(-d * 0.62);
  let d = swiatlo(0);
  for (let z = 1; z <= maks; z++) {
    const dol = d, zz = z * H, gora = d = swiatlo(z);
    const aoG = (i, j) => { let s = 0, n = 0; for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const m = i + a, k = j + b; if (m >= 0 && k >= 0 && m < nx && k < ny) { s += wag(gora[k * nx + m]); n++; } } return s / n; };
    if (prosto) {
      // Pasy pól wzdłuż dłuższego boku: jeden czworokąt na ciągły odcinek.
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        if (!strop(i, j, z)) continue;
        let k = i; while (k + 1 < nx && strop(k + 1, j, z)) k++;
        const dach = pole(i, j) === z, a = (wag(gora[j * nx + i]) + wag(gora[j * nx + k])) / 2, a2 = (wag(dol[j * nx + i]) + wag(dol[j * nx + k])) / 2 * 0.6;
        S.poziom(X(i), Y(j), X(k + 1), Y(j + 1), zz, dach ? R.DACH : R.PODLOGA, dach ? 1 : a);
        if (j === 0 || j === ny - 1 || !strop(i, j - 1, z) || !strop(i, j + 1, z)) S.spod(X(i), Y(j), X(k + 1), Y(j + 1), zz - 0.35, R.STROP, a2);
        i = k;
      }
    } else for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!strop(i, j, z)) continue;
      const dach = pole(i, j) === z;
      if (dach || gora[j * nx + i] < 3.2) S.poziom(X(i), Y(j), X(i + 1), Y(j + 1), zz, dach ? R.DACH : R.PODLOGA, dach ? 1 : [aoG(i, j), aoG(i + 1, j), aoG(i + 1, j + 1), aoG(i, j + 1)]);
      if (dol[j * nx + i] < 3.2) S.spod(X(i), Y(j), X(i + 1), Y(j + 1), zz - 0.35, R.STROP, wag(dol[j * nx + i]) * 0.62);
      // Podciąg pod stropem na granicy przęseł.
      if (i > 0 && strop(i - 1, j, z) && dol[j * nx + i] < 2.2) S.pion(X(i), Y(j + 1), X(i), Y(j), zz - 0.85, zz - 0.35, R.SLUP, 0.42);
    }
    // Czoła stropów: na obrysie prosta belka, na urwisku poszarpane zęby i pręty zbrojenia.
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (strop(i, j, z)) for (let b = 0; b < 4; b++) {
      const m = i + BOKI[b][0], n = j + BOKI[b][1];
      if (strop(m, n, z)) continue;
      const q = b === 0 ? [X(i), Y(j), X(i + 1), Y(j)] : b === 1 ? [X(i + 1), Y(j), X(i + 1), Y(j + 1)] : b === 2 ? [X(i + 1), Y(j + 1), X(i), Y(j + 1)] : [X(i), Y(j + 1), X(i), Y(j)];
      const obrys = m < 0 || n < 0 || m >= nx || n >= ny;
      S.pion(q[0], q[1], q[2], q[3], zz - (obrys ? 0.62 : 0.35), zz, R.SLUP, 0.86, 0.95);
      if (obrys || prosto) continue;
      const ox = BOKI[b][0], oy = BOKI[b][1], zeby = 3;
      for (let t = 0; t < zeby; t++) {
        const a = (t + 0.12 * los()) / zeby, c = (t + 0.75 + 0.25 * los()) / zeby, g = 0.4 + 2.1 * los() ** 1.6, op = 0.15 + g * (0.12 + 0.35 * los());
        const p = u => [q[0] + (q[2] - q[0]) * u, q[1] + (q[3] - q[1]) * u], A = p(a), B = p(c), sr = 0.25 + 0.5 * los();
        const C = [B[0] + (A[0] - B[0]) * sr * 0.5 + ox * g, B[1] + (A[1] - B[1]) * sr * 0.5 + oy * g], E = [A[0] + (B[0] - A[0]) * sr * 0.4 + ox * g * 0.8, A[1] + (B[1] - A[1]) * sr * 0.4 + oy * g * 0.8];
        S.q([...A, zz], [...B, zz], [...C, zz - op], [...E, zz - op], R.PODLOGA, 0.95);
        if (los() < 0.6) { const u = p(a + (c - a) * los()), dl = g + 0.8 + 2 * los(); S.pret([u[0] + ox * g * 0.5, u[1] + oy * g * 0.5, zz - 0.2], [u[0] + ox * dl, u[1] + oy * dl, zz - 0.3 - dl * (0.1 + 0.6 * los())], 0.03); }
      }
    }
  }
  // Słupy stoją do najwyższego sąsiedniego pola, na urwisku wystaje kikut.
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const naObrysie = i === 0 || j === 0 || i === nx || j === ny;
    if (prosto && !naObrysie && (i + j) % 2) continue;
    const top = Math.max(pole(i - 1, j - 1), pole(i, j - 1), pole(i - 1, j), pole(i, j));
    if (!top) continue;
    const nizej = Math.min(pole(i, j) || top, pole(i - 1, j) || top, pole(i, j - 1) || top), kikut = nizej < top || o.typ !== 'caly' ? los() * H * 1.1 : 0.5 * los();
    const r = naObrysie ? 0.42 : 0.5, zs = top * H + kikut;
    S.slup(X(i), Y(j), r, -14, zs, naObrysie ? 0.62 : 0.3, naObrysie ? 0.95 : 0.6);
    if (!prosto && kikut > 1.4) for (let t = 0; t < 3; t++) S.pret([X(i) + (los() - 0.5) * 0.6, Y(j) + (los() - 0.5) * 0.6, zs - 0.1], [X(i) + (los() - 0.5) * 2.2, Y(j) + (los() - 0.5) * 2.2, zs + 0.9 + 1.6 * los()], 0.03);
  }
  // Elewacja: pas podokienny, nadproże, filarki i głębokie ościeża. Z dalszej odległości jeden panel z oknami w shaderze.
  const wzor = o.zn % 3;
  for (let b = 0; b < 4; b++) for (let n = 0; n < krawedz(b); n++) {
    const [x0, y0, x1, y1, ci, cj] = odc(b, n), top = pole(ci, cj);
    for (let z = 0; z < top; z++) {
      if (!mur(b, n, z)) continue;
      const nx1 = BOKI[b][0] * 0.18, ny1 = BOKI[b][1] * 0.18, A = [x0 + nx1, y0 + ny1], B = [x1 + nx1, y1 + ny1], z0 = z * H - (z ? 0 : 14), z1 = z * H + H;
      const ao = zakres(0.6 + z * 0.05, 0.6, 1);
      if (prosto) { let k = z; while (k + 1 < top && mur(b, n, k + 1)) k++; S.pion(...A, ...B, z0, k * H + H, R.FASADA, ao, 1, wzor / 2); z = k; continue; }
      const zp = z * H + (wzor === 2 ? 0.45 : 1.05), zn = z * H + H - 0.75, w = (u, g = 0) => [A[0] + (B[0] - A[0]) * u - BOKI[b][0] * g, A[1] + (B[1] - A[1]) * u - BOKI[b][1] * g];
      S.pion(...A, ...B, z0, zp, R.SCIANA, ao); S.pion(...A, ...B, zn, z1, R.SCIANA, ao);
      const pola = wzor === 1 ? [[0.1, 0.9]] : [[0.1, 0.46], [0.54, 0.9]], gl = 0.42;
      let u0 = 0;
      for (const [a, c] of pola) {
        S.pion(...w(u0), ...w(a), zp, zn, R.SCIANA, ao); u0 = c;
        S.q([...w(a), zp], [...w(c), zp], [...w(c, gl), zp], [...w(a, gl), zp], R.PODLOGA, 0.8); S.q([...w(a, gl), zn], [...w(c, gl), zn], [...w(c), zn], [...w(a), zn], R.STROP, 0.4);
        S.q([...w(a), zp], [...w(a, gl), zp], [...w(a, gl), zn], [...w(a), zn], R.SCIANA, 0.6); S.q([...w(c, gl), zp], [...w(c), zp], [...w(c), zn], [...w(c, gl), zn], R.SCIANA, 0.6);
        // Część okien ma jeszcze szyby albo ramy, reszta to otwór na wylot.
        if (kosc(n * 7 + b, z * 3 + (a > 0.5 ? 1 : 0), o.zn + 60) < 0.3) S.q([...w(a, gl), zp], [...w(c, gl), zp], [...w(c, gl), zn], [...w(a, gl), zn], R.SZYBA, 0.7);
      }
      S.pion(...w(u0), ...B, zp, zn, R.SCIANA, ao);
    }
  }
  if (!o.hala) trzon(S, o, D, los, prosto);
  S.T = null; S.par = 0;
}
/** Trzon windowy wystaje ponad urwane stropy, obok niego biegną schody w odsłoniętej klatce. */
function trzon(S, o, D, los, prosto) {
  const { x, y, nx, ny, bx, by, nz } = o;
  if (nx < 3 || ny < 2) return;
  const i0 = Math.floor(nx / 2 - 0.5), i1 = Math.min(nx - 1, i0 + 1 + (nx > 6 ? 1 : 0)), j0 = Math.floor((ny - 1) / 2), x0 = x + i0 * bx + 0.6, x1 = x + i1 * bx - 0.4, y0 = y + j0 * by + 0.8, y1 = y0 + by * 0.8;
  const top = Math.min(nz, D.pole(i0, j0) + Math.floor(los() * (o.typ === 'caly' ? 2 : 5)) + 1) * H + 0.8;
  for (const [a, b, c, d] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]) {
    const zs = top - los() * (o.typ === 'caly' ? 0.6 : 5);
    S.pion(a, b, c, d, 0, zs, R.TRZON, 0.34, 0.9);
    if (!prosto) for (let t = 0; t < 4; t++) { const u = t / 4, v = (t + 0.4 + 0.6 * los()) / 4, g = los() * 2.6; S.q([a + (c - a) * u, b + (d - b) * u, zs], [a + (c - a) * v, b + (d - b) * v, zs], [a + (c - a) * v, b + (d - b) * v, zs + g], [a + (c - a) * u, b + (d - b) * u, zs + g * los()], R.TRZON, 0.95); }
  }
  const sy = y + 0.9, sx0 = x + (i0 ? i0 - 1 : i1 + 1) * bx + 0.8, sx1 = sx0 + bx - 1.6;
  if (sx1 > x + nx * bx) return;
  for (let z = 0; z < D.pole(i0 ? i0 - 1 : i1 + 1, 0); z++) {
    const z0 = z * H + 0.05, m = z0 + H / 2;
    S.q([sx0, sy, z0], [sx1, sy, m], [sx1, sy + 1.4, m], [sx0, sy + 1.4, z0], R.PODLOGA, 0.62); S.q([sx1, sy + 1.5, m], [sx0, sy + 1.5, z0 + H], [sx0, sy + 2.9, z0 + H], [sx1, sy + 2.9, m], R.PODLOGA, 0.5);
    if (!prosto) S.q([sx0, sy, z0 - 0.3], [sx1, sy, m - 0.3], [sx1, sy, m + 0.05], [sx0, sy, z0 + 0.05], R.SLUP, 0.7);
  }
}
/** Daleki budynek: bryły z pogrupowanych pól, a ramy, stropy i elewację rysuje shader. */
function budynekZDala(S, o, D, lod, mur) {
  const { x, y, nx, ny, bx, by } = o, gx = Math.min(nx, lod === 2 ? 5 : 2), gy = Math.min(ny, lod === 2 ? 4 : ny > nx ? 2 : 1);
  if (lod === 3 && gx > 1 && gy > 1 && nx * ny < 20) return budynekZDalaBryly(S, o, D, mur, 1, 1, lod);
  return budynekZDalaBryly(S, o, D, mur, gx, gy, lod);
}
function budynekZDalaBryly(S, o, D, mur, gx, gy, lod) {
  const { x, y, nx, ny, bx, by } = o, I = k => Math.round(k * nx / gx), J = k => Math.round(k * ny / gy), W = [];
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    let s = 0, n = 0;
    for (let b = J(j); b < J(j + 1); b++) for (let a = I(i); a < I(i + 1); a++) { s += D.pole(a, b); n++; }
    W.push(n ? s / n * H : 0);
  }
  const w = (i, j) => i < 0 || j < 0 || i >= gx || j >= gy ? 0 : W[j * gx + i];
  const udzial = (b, od, doK, top) => { let s = 0, n = 0; for (let k = od; k < doK; k++) for (let z = 0; z < top; z += 2) { s += mur(b, k, z) ? 1 : 0; n++; } return n ? s / n : 0; };
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const h = w(i, j), x0 = x + I(i) * bx, x1 = x + I(i + 1) * bx, y0 = y + J(j) * by, y1 = y + J(j + 1) * by, t = Math.round(h / H);
    if (h < 1) continue;
    S.poziom(x0, y0, x1, y1, h, R.DACH, 1);
    // Kikuty słupów i resztki ścian nad dachem: bez nich ruina z daleka ma równy wierzch jak cały dom.
    if (lod === 2 && o.typ !== 'nalesnik') for (let k = 0; k < 2; k++) {
      const q = kosc(i + 7 * k, j, o.zn + 71), g = 1.5 + 5.5 * kosc(i, j + 5 * k, o.zn + 72);
      if (q < 0.3) continue;
      if (k) S.pion(x0, y0, x0 + (x1 - x0) * q, y0, h, h + g, R.SLUP, 0.9); else S.pion(x0, y0 + (y1 - y0) * q, x0, y0, h, h + g, R.SLUP, 0.9);
    }
    const sc = [[x0, y0, x1, y0, w(i, j - 1), 0, I(i), I(i + 1), j === 0], [x1, y0, x1, y1, w(i + 1, j), 1, J(j), J(j + 1), i === gx - 1], [x1, y1, x0, y1, w(i, j + 1), 2, I(i), I(i + 1), j === gy - 1], [x0, y1, x0, y0, w(i - 1, j), 3, J(j), J(j + 1), i === 0]];
    for (const [a, b, c, d, s, bok, od, doK, zew] of sc) if (s < h - 0.5) S.pion(a, b, c, d, zew ? -14 : s, h, R.SZKIELET, zew ? 0.55 : 0.8, 1, zew ? udzial(bok, od, doK, t) : 0);
  }
}
/** Naleśnik: stos zapadniętych stropów. */
function nalesnik(S, o, lod) {
  const los = losowe(o.zn), W = o.nx * o.bx, L = o.ny * o.by, n = lod >= 2 ? 1 : Math.min(9, 3 + Math.floor(o.nz * 0.5)), k = lod ? 1 : 3;
  S.cx = o.x + W / 2; S.cy = o.y + L / 2; S.nr = o.nr; S.T = null;
  const wys = 1.6 + n * 1.05, tx = (los() - 0.5) * 0.16, ty = (los() - 0.5) * 0.16;
  if (lod >= 2) { S.poziom(o.x, o.y, o.x + W, o.y + L, 7, R.DACH, 1); for (const [a, b, c, d] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) S.pion(o.x + a * W, o.y + b * L, o.x + c * W, o.y + d * L, -6, 7, R.SZKIELET, 0.5, 0.9, 0); return; }
  for (let s = 0; s < n; s++) {
    const dx = (los() - 0.5) * 5, dy = (los() - 0.5) * 5, z0 = 0.8 + s * 1.05, w = 0.98 - s * 0.03 * los(), P = [];
    for (let j = 0; j <= k; j++) for (let i = 0; i <= k; i++) { const u = (i / k - 0.5) * w, v = (j / k - 0.5) * w; P.push([S.cx + u * W + dx, S.cy + v * L + dy, z0 + u * W * tx + v * L * ty + (los() - 0.4) * (lod ? 0.5 : 1.3)]); }
    const p = (i, j) => P[j * (k + 1) + i], dol = (a, g = 0.36) => [a[0], a[1], a[2] - g];
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) S.q(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), s === n - 1 ? R.DACH : R.PODLOGA, s === n - 1 ? 1 : 0.4);
    for (let i = 0; i < k; i++) { S.q(dol(p(i, 0)), dol(p(i + 1, 0)), p(i + 1, 0), p(i, 0), R.SLUP, 0.75); S.q(dol(p(i + 1, k)), dol(p(i, k)), p(i, k), p(i + 1, k), R.SLUP, 0.75); S.q(dol(p(k, i)), dol(p(k, i + 1)), p(k, i + 1), p(k, i), R.SLUP, 0.75); S.q(dol(p(0, i + 1)), dol(p(0, i)), p(0, i), p(0, i + 1), R.SLUP, 0.75); }
    if (!lod) for (let i = 0; i < 14; i++) { const a = los() * 4 | 0, u = los(), e = a & 1 ? [a === 1 ? 0.5 : -0.5, u - 0.5] : [u - 0.5, a ? 0.5 : -0.5], q = [S.cx + e[0] * W * w + dx, S.cy + e[1] * L * w + dy, z0 + e[0] * W * tx + e[1] * L * ty]; S.pret(q, [q[0] + e[0] * 5 * los(), q[1] + e[1] * 5 * los(), q[2] + 1.6 * los() - 0.9], 0.03); }
  }
  for (let i = 0; i < 6; i++) S.slup(o.x + los() * W, o.y + los() * L, 0.45, 0, wys + los() * 3, 0.4, 0.9);
}

// ── Kwartał ──────────────────────────────────────────────────────────────────────────────────────────────────
/** Usypisko gruzu: suma pryzm budynków i wał na środku zburzonych. */
function gruz(S, bud, a, b, zn, lod, ile = 1) {
  const los = losowe(zn + 900);
  const wys = (x, y) => {
    let r = 0;
    for (const o of bud) {
      const W = o.nx * o.bx, L = o.ny * o.by, dx = Math.max(o.x - x, 0, x - o.x - W), dy = Math.max(o.y - y, 0, y - o.y - L), d = Math.sqrt(dx * dx + dy * dy);
      const m = o.gruz ?? (o.typ === 'caly' ? 2.4 : o.typ === 'nalesnik' ? 4.5 : 6.5), zas = 5 + m * 2.1, wew = Math.min(x - o.x, o.x + W - x, y - o.y, o.y + L - y);
      const f = d > 0 ? Math.pow(Math.max(0, 1 - d / zas), 1.35) : o.typ === 'caly' ? 1 - 0.8 * gladko(1, 9, wew) : 1 - 0.4 * gladko(2, 14, wew);
      r = Math.max(r, m * f) + Math.min(r, m * f) * 0.35;
    }
    // Ku krawędzi kwartału pryzma schodzi do zera, żeby nie kończyła się pionową ścianą nad chodnikiem.
    r *= gladko(0, 11, Math.min(a - Math.abs(x), b - Math.abs(y)));
    return r * (0.45 + 1.1 * szum(x / 11, y / 11, zn)) + 0.55 * ile * szum(x / 23, y / 23, zn + 3) ** 2 + (szum(x / 3.1, y / 3.1, zn + 7) - 0.5) * Math.min(1.5, r * 0.45) - 0.22;
  };
  S.T = null; S.nr = 255; S.cx = S.cy = 0;
  // Z daleka zostają tylko prawdziwe hałdy. Rzadki gruz podwórza maluje grunt, bo gładki arkusz zlewałby kwartał w jedną kostkę.
  const kr = [3.2, 7, 13, 19][lod], n = Math.ceil(2 * a / kr), m = Math.ceil(2 * b / kr), P = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const brzeg = i === 0 || j === 0 || i === n || j === m, x = -a + 2 * a * i / n + (brzeg || lod > 1 ? 0 : (los() - 0.5) * kr * 0.5), y = -b + 2 * b * j / m + (brzeg || lod > 1 ? 0 : (los() - 0.5) * kr * 0.5), h = wys(x, y);
    P.push([x, y, brzeg ? Math.min(h, -0.3) : h]);
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const q = [P[j * (n + 1) + i], P[j * (n + 1) + i + 1], P[(j + 1) * (n + 1) + i + 1], P[(j + 1) * (n + 1) + i]];
    const sr = (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4;
    if (lod < 2 ? Math.max(q[0][2], q[1][2], q[2][2], q[3][2]) > [0.12, 0.45][lod] : sr > [2.1, 3][lod - 2]) S.q(q[0], q[1], q[2], q[3], R.USYP, q.map(v => zakres(0.72 + v[2] * 0.05, 0.7, 1)));
  }
  const plyt = [Math.round(640 * ile), Math.round(26 * ile), 0, 0][lod], L2 = losowe(zn + 901);
  for (let i = 0, proby = 0; i < plyt && proby < plyt * 9; proby++) {
    const x = (L2() * 2 - 1) * (a - 2), y = (L2() * 2 - 1) * (b - 2), h = wys(x, y), g = L2();
    if (h < 0.35 && g > 0.06) continue;
    const d = lod ? 1 + 6 * L2() ** 2.4 : 0.32 + 4 * L2() ** 4, sz = d * (0.4 + 0.55 * L2()), px = (L2() - 0.5) * 0.95, py = (L2() - 0.5) * 0.95;
    S.plyta(x, y, h + Math.abs(px) * d * 0.4 + 0.1, d, sz, Math.min(0.16 + 0.14 * L2(), d * 0.4), L2() * 6.283, px, py, R.PLYTA, 0.92);
    if (!lod && L2() < 0.35) for (let t = 0; t < 2; t++) S.pret([x + (L2() - 0.5) * d, y + (L2() - 0.5) * sz, h + 0.5], [x + (L2() - 0.5) * d * 2.6, y + (L2() - 0.5) * d * 2.6, h + 1 + 1.8 * L2()], 0.03);
    i++;
  }
}
const TYPY = ['caly', 'caly', 'zlamany', 'skos', 'zlamany', 'nalesnik', 'pochylony'];
/** Układy budynków w kwartale. Rodzaj: gęsta zabudowa, bloki, mieszany, śródmieście, wieżowiec, hale, rumowisko, małe parcele. */
export const UKLADY = {
  pierzeja(los, a, b) {
    const w = [], d = 13.6, dod = (x0, y0, W, L, nz) => w.push({ x: x0, y: y0, W, L, nz });
    for (const s of [-1, 1]) { let x = -a + 1; while (x < a - 16) { const W = Math.min(a - 1 - x, 20 + 22 * los()), y0 = s < 0 ? -b + 1 : b - 1 - d; if (W > 11) dod(x, y0, W, d, 5 + 8 * los()); x += W + (los() < 0.25 ? 7 : 1.2); } }
    for (const s of [-1, 1]) { let y = -b + d + 3; while (y < b - d - 12) { const L = Math.min(b - d - 3 - y, 18 + 16 * los()); if (L > 11) dod(s < 0 ? -a + 1 : a - 1 - d, y, d, L, 5 + 7 * los()); y += L + 1.5; } }
    if (los() < 0.7) dod(-14 + 10 * los(), -8, 24, 15, 2 + 3 * los());
    return w;
  },
  bloki(los, a, b) { const w = [], n = 3, pion = los() < 0.5; for (let i = 0; i < n; i++) { const c = ((i + 0.5) / n - 0.5) * 2, sk = (los() - 0.5) * 14; if (pion) w.push({ x: c * (a - 2) - 7.2, y: -b + 5 + Math.max(0, sk), W: 14.4, L: 2 * b - 12 - Math.abs(sk), nz: 9 + 9 * los() }); else w.push({ x: -a + 5 + Math.max(0, sk), y: c * (b - 2) - 7, W: 2 * a - 12 - Math.abs(sk), L: 14, nz: 9 + 9 * los() }); } return w; },
  mieszany(los, a, b) { const s = los() < 0.5 ? -1 : 1; return [{ x: s < 0 ? -a + 4 : a - 34, y: -b + 6, W: 30, L: 29, nz: 19 + 14 * los() }, { x: s < 0 ? -a + 40 : -a + 3, y: -b + 3, W: 2 * a - 44, L: 15, nz: 6 + 6 * los() }, { x: -a + 3, y: b - 20, W: a - 6, L: 16, nz: 7 + 6 * los() }, { x: 4, y: b - 24, W: a - 8, L: 20, nz: 4 + 9 * los() }, { x: s < 0 ? a - 24 : -a + 4, y: -b + 24, W: 20, L: 24, nz: 5 + 6 * los() }]; },
  srodmiescie(los, a, b) { const t = () => 24 + 24 * los() ** 1.4; return [{ x: -a + 3, y: -b + 3, W: 36, L: 34, nz: t() }, { x: a - 37, y: -b + 5, W: 33, L: 38, nz: t() }, { x: -a + 5, y: b - 38, W: 38, L: 33, nz: t() * 0.7 }, { x: a - 40, y: b - 40, W: 36, L: 36, nz: t() }, { x: -12, y: -10, W: 22, L: 20, nz: 4 + 4 * los() }]; },
  wiezowiec(los, a, b) { const W = 48 + 8 * los(); return [{ x: -W / 2 + 6 * (los() - 0.5), y: -W / 2, W, L: W, nz: 48 + 22 * los() }, { x: -a + 3, y: -b + 3, W: 26, L: 24, nz: 5 + 5 * los() }, { x: a - 30, y: b - 28, W: 26, L: 24, nz: 6 + 8 * los() }, { x: -a + 4, y: b - 26, W: 30, L: 21, nz: 4 + 4 * los() }, { x: a - 28, y: -b + 4, W: 24, L: 26, nz: 5 + 8 * los() }]; },
  hale(los, a, b) { return [{ x: -a + 4, y: -b + 4, W: a * 1.1, L: 2 * b - 10, nz: 3, hala: 1 }, { x: a * 0.25, y: -b + 6, W: a * 0.68, L: b - 10, nz: 2 + 2 * los(), hala: 1 }, { x: a * 0.25, y: 4, W: a * 0.68, L: b - 10, nz: 4 + 5 * los() }]; },
  powalony(los, a, b) { const s = los() < 0.5 ? -1 : 1, y = -14 + 6 * (los() - 0.5); return [{ x: s < 0 ? -a + 3 : a - 27, y, W: 24, L: 26, nz: 21 + 5 * los(), typ: 'przewrocony', gruz: 5 }, { x: -a + 5, y: -b + 3, W: a * 0.8, L: 14, nz: 3 + 6 * los() }, { x: a * 0.2, y: -b + 3, W: a * 0.72, L: 15, nz: 4 + 7 * los() }, { x: -a + 8, y: b - 19, W: a * 1.1, L: 15, nz: 4 + 6 * los() }]; },
  rumowisko(los, a, b) { const w = []; for (let i = 0; i < 5; i++) w.push({ x: -a + 6 + (2 * a - 40) * los(), y: -b + 5 + (2 * b - 34) * los(), W: 20 + 14 * los(), L: 17 + 10 * los(), nz: 3 + 9 * los(), typ: ['nalesnik', 'skos', 'nalesnik', 'zlamany', 'pochylony'][i] }); return w; },
  parcela(los, a, b) { return [{ x: -a + 2, y: -b + 2, W: a * 1.0, L: 2 * b - 5, nz: 5 + 7 * los() }, { x: a * 0.12, y: -b + 3, W: a * 0.78, L: b * 0.9, nz: 3 + 6 * los() }, { x: a * 0.12, y: b * 0.1, W: a * 0.78, L: b * 0.75, nz: 2 + 5 * los() }]; },
  zwal(los, a, b) { return [{ x: -a * 0.6, y: -b * 0.6, W: a * 0.9, L: b * 1.1, nz: 4 + 4 * los(), typ: los() < 0.5 ? 'nalesnik' : 'skos' }]; }
};
function kwartal(rodzaj, zn, a, b) {
  const los = losowe(zn), w = UKLADY[rodzaj](los, a, b);
  return w.map((o, nr) => {
    const kx = o.hala ? 11 : 6.6 + 1.2 * los(), ky = o.hala ? 11 : 6.4 + 1.2 * los(), nx = Math.max(1, Math.round(o.W / kx)), ny = Math.max(1, Math.round(o.L / ky)), nz = Math.max(1, Math.round(o.nz));
    let typ = o.typ ?? TYPY[Math.floor(los() * TYPY.length)];
    // Wieże nie składają się w naleśnik, a niskie domy nie przewracają się w całości.
    if (typ === 'nalesnik' && nz > 14) typ = 'zlamany';
    if (typ === 'pochylony' && (nz < 8 || nz > 34)) typ = nz < 8 ? 'skos' : 'caly';
    // Lekki dach hali daje mało gruzu, a zapadnięte pola rysuje na nim shader.
    return { gruz: o.gruz ?? (o.hala ? 1.3 : undefined), hala: !!o.hala, x: o.x, y: o.y, nx, ny, bx: o.W / nx, by: o.L / ny, nz, typ, zn: zn * 31 + nr * 7 + 1, nr };
  });
}
/** Skoszony kwartał: równe fundamenty z kikutami słupów, zmiecione pryzmy, stosy kostek czekające na wywóz. */
function fundamenty(S, zn, a, b, lod) {
  const los = losowe(zn), bud = [{ x: -a + 6, y: -b + 6, W: a * 0.9, L: 2 * b - 14 }, { x: a * 0.12, y: -b + 8, W: a * 0.75, L: b * 0.8 }, { x: a * 0.12, y: b * 0.02, W: a * 0.75, L: b * 0.82 }];
  bud.forEach((o, nr) => {
    const nx = Math.round(o.W / 7), ny = Math.round(o.L / 7);
    // Płyta leży na gruncie i nachyla się razem z nim (numer 255), inaczej na zboczu wystawałaby rogiem.
    S.T = null; S.nr = 255; S.cx = S.cy = 0;
    if (lod > 1) { if (!nr) S.poziom(o.x, o.y, o.x + o.W, o.y + o.L, 0.2, R.PODLOGA, 1); return; }
    S.poziom(o.x, o.y, o.x + o.W, o.y + o.L, 0.28, R.PODLOGA, 1);
    for (const [c, d, e, f] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) S.pion(o.x + c * o.W, o.y + d * o.L, o.x + e * o.W, o.y + f * o.L, -14, 0.28, R.SLUP, 0.6, 0.9);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      if (lod && (i + j) % 2) continue;
      const x = o.x + i * o.W / nx, y = o.y + j * o.L / ny, h = 0.9 + 1.7 * los();
      S.slup(x, y, 0.5, 0.4, h, 0.8, 1); S.poziom(x - 0.5, y - 0.5, x + 0.5, y + 0.5, h, R.SLUP, 1);
      if (!lod) for (let t = 0; t < 4; t++) S.pret([x + (t & 1 ? 0.3 : -0.3), y + (t & 2 ? 0.3 : -0.3), h], [x + (t & 1 ? 0.3 : -0.3) + (los() - 0.5) * 0.6, y + (t & 2 ? 0.3 : -0.3) + (los() - 0.5) * 0.6, h + 0.9 + los()], 0.035);
    }
  });
  if (lod > 1) return;
  for (let s = 0; s < 3; s++) {
    const x = -a + 14 + los() * (2 * a - 34), y = -b + 10 + los() * (2 * b - 26), n = 3 + (los() * 3 | 0), m = 2 + (los() * 3 | 0);
    S.nr = 255;
    for (let k = 0; k < 2; k++) for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { if (k && los() < 0.35) continue; S.plyta(x + i * 3.3, y + j * 3.3, 0.45 + 1.4 + k * 2.75, 1.45, 1.45, 1.35, (los() - 0.5) * 0.06, 0, 0, R.PLYTA, 1); }
  }
}
/** Estakada: przęsło 70 m wzdłuż x. Odmiany: całe, urwane, zwalone, sam filar. */
function estakada(S, odm, lod) {
  const los = losowe(odm * 77 + 5), z = 15, w = 13, dl = 35.5;
  S.T = null; S.nr = 255; S.cx = S.cy = 0;
  const filar = x => {
    S.pion(x - 1.6, -4, x + 1.6, -4, -14, z - 3.4, R.SLUP, 0.6, 0.8); S.pion(x + 1.6, -4, x + 1.6, 4, -14, z - 3.4, R.SLUP, 0.6, 0.8); S.pion(x + 1.6, 4, x - 1.6, 4, -14, z - 3.4, R.SLUP, 0.6, 0.8); S.pion(x - 1.6, 4, x - 1.6, -4, -14, z - 3.4, R.SLUP, 0.6, 0.8);
    for (const s of [-1, 1]) S.q([x + 1.9 * s, -5 * s, z - 3.4], [x + 1.9 * s, 5 * s, z - 3.4], [x + 1.9 * s, 11 * s, z - 1.6], [x + 1.9 * s, -11 * s, z - 1.6], R.SLUP, 0.7);
    S.spod(x - 1.9, -11, x + 1.9, 11, z - 1.6, R.STROP, 0.4);
  };
  const dech = (x0, x1, z0, z1, sk = 0) => {
    const p = (x, y, d = 0) => [x, y, z0 + (z1 - z0) * (x - x0) / (x1 - x0) + y * sk + d];
    S.q(p(x0, -w), p(x1, -w), p(x1, w), p(x0, w), R.JEZDNIA, 1); S.q(p(x0, w * 0.5, -2.2), p(x1, w * 0.5, -2.2), p(x1, -w * 0.5, -2.2), p(x0, -w * 0.5, -2.2), R.STROP, 0.45);
    for (const s of [-1, 1]) {
      S.q(p(x0, s * w * 0.5, -2.2), p(x1, s * w * 0.5, -2.2), p(x1, s * w, -0.6), p(x0, s * w, -0.6), R.STROP, 0.55); S.q(p(x0, s * w, -0.6), p(x1, s * w, -0.6), p(x1, s * w, 1.1), p(x0, s * w, 1.1), R.SLUP, 0.95);
      if (!lod) { S.q(p(x0, s * (w - 0.4), 0), p(x1, s * (w - 0.4), 0), p(x1, s * (w - 0.4), 1.1), p(x0, s * (w - 0.4), 1.1), R.SLUP, 0.8); S.q(p(x0, s * w, 1.1), p(x1, s * w, 1.1), p(x1, s * (w - 0.4), 1.1), p(x0, s * (w - 0.4), 1.1), R.SLUP, 1); }
    }
    for (const x of [x0, x1]) S.q(p(x, -w, -0.6), p(x, w, -0.6), p(x, w * 0.5, -2.2), p(x, -w * 0.5, -2.2), R.SLUP, 0.7);
  };
  filar(-dl + 1);
  if (odm === 0) dech(-dl, dl, z, z);
  if (odm === 1) { dech(-dl, -dl + 28, z, z - 0.4); if (!lod) for (let i = 0; i < 22; i++) { const y = -w + 2 * w * los(); S.pret([-dl + 28, y, z - 0.6], [-dl + 30 + 3 * los(), y + los() - 0.5, z - 1 - 2.4 * los()], 0.07); } }
  if (odm === 2) { dech(-dl + 2, dl - 4, z - 0.6, 1.2, 0.05); }
  const o = [{ x: odm === 1 ? 2 : -10, y: -9, nx: 1, ny: 1, bx: odm ? 26 : 1, by: 18, typ: 'skos', gruz: [0, 4, 3, 1.5][odm] }];
  if (odm) gruz(S, o, dl, 22, 400 + odm, lod, 0.4);
}

/** Cały katalog: { slowa, wzory: [{ rodzaj, a, b, wys, poziomy: [[pierwsza paczka, ile], …] }] }. */
export function katalogKwartalow({ odmian = 3, postep = null } = {}) {
  const S = new Sciany(), wzory = [];
  const dodaj = (rodzaj, a, b, wys, f) => {
    const poziomy = [];
    for (let lod = 0; lod < POZIOMOW; lod++) {
      const od = S.n / PACZKA;
      f(lod);
      while (S.n % PACZKA) { if ((S.n + 1) * SLOW > S.b.length) { const w = new Uint32Array(S.b.length * 2); w.set(S.b); S.b = w; } S.b.fill(0, S.n * SLOW, ++S.n * SLOW); }
      poziomy.push([od, S.n / PACZKA - od]);
    }
    wzory.push({ rodzaj, a, b, wys, poziomy });
    postep?.(wzory.length);
  };
  const DUZE = { pierzeja: [64, 47], bloki: [64, 47], mieszany: [64, 47], srodmiescie: [57, 57], wiezowiec: [57, 57], hale: [64, 47], powalony: [64, 47], rumowisko: [64, 47], parcela: [25, 20], zwal: [25, 20] };
  for (const [rodzaj, [a, b]] of Object.entries(DUZE)) for (let k = 0; k < (rodzaj === 'wiezowiec' || rodzaj === 'zwal' || rodzaj === 'hale' || rodzaj === 'powalony' ? 2 : odmian); k++) {
    const zn = 100 + wzory.length * 13 + k, bud = kwartal(rodzaj, zn, a, b);
    dodaj(rodzaj, a, b, Math.max(...bud.map(o => o.nz)) * H, lod => { for (const o of bud) if (o.typ === 'nalesnik') nalesnik(S, o, lod); else budynek(S, o, lod); gruz(S, bud, a, b, zn, lod, a < 30 ? 0.35 : 1); });
  }
  for (let k = 0; k < 2; k++) dodaj('fundamenty', 64, 47, 6, lod => fundamenty(S, 700 + k, 64, 47, lod));
  for (let k = 0; k < 4; k++) dodaj('estakada', 36, 22, 16, lod => estakada(S, k, lod));
  return { slowa: S.b.slice(0, S.n * SLOW), wzory };
}
