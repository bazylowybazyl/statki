// WYPIEK POLA ODLEGŁOŚCI JEDNEGO MODELU (kawałek pudła wzdłuż lotu). Wejście: trójkąty własne i tła, wyjście: strumienie drzewa komórek
// (`src/game/ringStocznia/bryly21/drzewo21.js`).
//
// ZNAK nie bierze się ze zwrotu ścian, bo modele to setki przenikających się brył. Siatka sześcianów `h` rozdziela przestrzeń: sześciany
// przecięte przez trójkąt są ścianą, a od miejsc, którymi się lata (niebo, osie przejść), rozlewa się wolna przestrzeń. Najpierw w dużych
// sześcianach (32 m), potem w małych najwyżej 64 m dalej. Co zostało, jest wnętrzem bryły, także sala za wąskim oknem albo szczeliną.
// ODLEGŁOŚĆ jest dokładna, od prawdziwych trójkątów (`bvh.mjs`), a liczą się tylko te, których dotyka wolna przestrzeń.
// CIENKA BLACHA ma wolną przestrzeń z obu stron: dostaje grubość 2 · `gruba`, inaczej zniknęłaby między punktami siatki.
import { Bvh } from './bvh.mjs';
import { DEKODER21, NOWE21, koduj21, posrednia21 } from '../../src/game/ringStocznia/bryly21/drzewo21.js';

/** Najwięcej, o ile pole może zawyżyć odległość przy ścianie [m] (umowa: 8 z zaokrągleniem kodu). Dalej o `DALEJ` więcej na metr, bo tyle odejmuje
 *  odczyt (`kanal21.js: SKALA`). `NAPRZOD`: w zabudowie miasta (tolerancja ≥ 3) ściana pola stoi o tyle przed modelem i ma większy luz w obie strony. */
const ZAKAMAREK = 64, NAD = 7, DALEJ = .28, NAPRZOD = 5, BEZ_KODU = 9999, WOLNE = 2, SCIANA = 1, GLEBOKA = 3, CIENKA = 2, UKRYTA = 0, LICO = 1;
const SASIEDZI = []; for (let k = -2; k <= 2; k++) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) SASIEDZI.push([i, j, k, i * i + j * j + k * k]);
SASIEDZI.sort((a, b) => a[3] - b[3]);
const SAS = Int32Array.from(SASIEDZI.flatMap((q) => q.slice(0, 3)));

/** Trójkąty, których pudło dotyka obszaru. */
function wycinek(t, p) {
  const w = [];
  for (let o = 0; o < t.length; o += 9) { let ok = true; for (let k = 0; k < 3 && ok; k++) { const a = t[o + k], b = t[o + 3 + k], c = t[o + 6 + k]; if (Math.max(a, b, c) < p[k] || Math.min(a, b, c) > p[k + 3]) ok = false; } if (ok) w.push(o); }
  const r = new Float32Array(w.length * 9); w.forEach((o, i) => r.set(t.subarray(o, o + 9), 9 * i)); return r;
}

/** Wolna przestrzeń całego modelu w dużych sześcianach, od boków `sciany` i osi `ziarna`; do przekazania wątkom (pamięć wspólna). `zWlasnymi` false — samo tło. */
export function wolneZgrubnie(P, zWlasnymi = true, h = 32) {
  const [X, Y, Z] = P.od, [a, b, c] = P.komorka, z = P.zapas, p = [X - z[0], Y - z[1], Z - z[2], X + P.n[0] * a + z[3], Y + P.n[1] * b + z[4], Z + P.n[2] * c + z[5]], K = new Kostki(p, h, true), [nx, ny, nz] = K.n;
  if (zWlasnymi) K.sciany(P.wlasne); K.sciany(P.tlo);
  K.rozlej((siej) => {
    const sprobuj = (i, j, k) => { if (!P.wBryle(p[0] + (i + .5) * h, p[1] + (j + .5) * h, p[2] + (k + .5) * h)) siej(i, j, k); };
    for (const s of P.sciany) { const dr = s[1] === '1'; if (s[0] === 'z') for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) sprobuj(i, j, dr ? nz - 1 : 0); else for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) sprobuj(i, dr ? ny - 1 : 0, k); }
    for (const [x, y, q] of P.ziarna) sprobuj(Math.floor((x - p[0]) / h), Math.floor((y - p[1]) / h), Math.floor((q - p[2]) / h));
  });
  return { p, h, n: K.n, s: K.s };
}

/** Siatka sześcianów kawałka: ściany z trójkątów i rozlana wolna przestrzeń. */
class Kostki {
  constructor(p, h, wspolna = false) { this.p = p; this.h = h; this.n = [0, 1, 2].map((k) => Math.ceil((p[k + 3] - p[k]) / h)); const [a, b, c] = this.n; this.s = new Uint8Array(wspolna ? new SharedArrayBuffer(a * b * c) : a * b * c); this.sy = a; this.sz = a * b; }
  sciany(t) {
    const { p, h, n, s, sy, sz } = this, st = [], pol = h / 2 * 1.0001;
    for (let o = 0; o < t.length; o += 9) {
      st.push([t[o], t[o + 1], t[o + 2], t[o + 3], t[o + 4], t[o + 5], t[o + 6], t[o + 7], t[o + 8]]);
      while (st.length) {
        const q = st.pop(), lo = [0, 0, 0], hi = [0, 0, 0]; let poza = false, dl = 0;
        for (let k = 0; k < 3; k++) { const a = Math.min(q[k], q[3 + k], q[6 + k]), b = Math.max(q[k], q[3 + k], q[6 + k]); lo[k] = Math.max(0, Math.floor((a - p[k]) / h)); hi[k] = Math.min(n[k] - 1, Math.floor((b - p[k]) / h)); if (lo[k] > hi[k]) poza = true; dl = Math.max(dl, hi[k] - lo[k]); }
        if (poza) continue;
        const ile = [0, 1, 2].filter((k) => hi[k] > lo[k] + 1).length;
        if (dl > 12 && ile > 1) {      // ukośny i duży: połowienie najdłuższego boku
          const L = [0, 3, 6].map((a) => { const b = (a + 3) % 9; return (q[a] - q[b]) ** 2 + (q[a + 1] - q[b + 1]) ** 2 + (q[a + 2] - q[b + 2]) ** 2; }), e = L.indexOf(Math.max(...L)) * 3, f = (e + 3) % 9, g = (e + 6) % 9, m = [0, 1, 2].map((k) => (q[e + k] + q[f + k]) / 2);
          st.push([q[e], q[e + 1], q[e + 2], ...m, q[g], q[g + 1], q[g + 2]], [...m, q[f], q[f + 1], q[f + 2], q[g], q[g + 1], q[g + 2]]); continue;
        }
        const ex = q[3] - q[0], ey = q[4] - q[1], ez = q[5] - q[2], fx = q[6] - q[0], fy = q[7] - q[1], fz = q[8] - q[2], nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, r = pol * (Math.abs(nx) + Math.abs(ny) + Math.abs(nz));
        const E = [ex, ey, ez, q[6] - q[3], q[7] - q[4], q[8] - q[5], q[0] - q[6], q[1] - q[7], q[2] - q[8]];
        for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
          const id = i + sy * j + sz * k; if (s[id]) continue;
          const cx = p[0] + (i + .5) * h, cy = p[1] + (j + .5) * h, cz = p[2] + (k + .5) * h, d = nx * (q[0] - cx) + ny * (q[1] - cy) + nz * (q[2] - cz); if (Math.abs(d) > r) continue;
          let ok = true;
          for (let e = 0; e < 9 && ok; e += 3) for (let os = 0; os < 3; os++) {      // osie krawędzi × osie świata
            const u = (os + 1) % 3, v = (os + 2) % 3, a = -E[e + v], b = E[e + u], cu = [cx, cy, cz][u], cv = [cx, cy, cz][v], p0 = a * (q[u] - cu) + b * (q[v] - cv), p1 = a * (q[3 + u] - cu) + b * (q[3 + v] - cv), p2 = a * (q[6 + u] - cu) + b * (q[6 + v] - cv), R = pol * (Math.abs(a) + Math.abs(b));
            if (Math.min(p0, p1, p2) > R || Math.max(p0, p1, p2) < -R) { ok = false; break; }
          }
          if (ok) s[id] = SCIANA;
        }
      }
    }
  }
  rozlej(ziarna) {
    const { n, s, sy, sz } = this, [nx, ny, nz] = n; let st = new Int32Array(1 << 20), m = 0;
    const doloz = (id) => { if (m === st.length) { const q = new Int32Array(st.length * 2); q.set(st); st = q; } st[m++] = id; };
    ziarna((i, j, k) => { if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) { const id = i + sy * j + sz * k; if (!s[id]) { doloz(id); this._bieg(st[--m], doloz); while (m) this._bieg(st[--m], doloz); } } });
  }
  /**
   * Wolna przestrzeń z siatki zgrubnej `Z` (tam, gdzie zmieści się statek) i najwyżej `metrow` dalej drogą przez małe sześciany. Zakamarek przy ścianie
   * zostaje wolny, a sala za wąskim oknem, świetlikiem albo szczeliną jest wnętrzem bryły.
   */
  rozlejBlisko(Z, metrow) {
    const { n, s, sy, sz, p, h } = this, [nx, ny, nz] = n, os = [0, 1, 2].map((k) => Int32Array.from({ length: n[k] }, (_, i) => Math.floor((p[k] + (i + .5) * h - Z.p[k]) / Z.h))), [a, b, c] = Z.n; let st = new Int32Array(1 << 20), m = 0, nast, w;
    const doloz = (id) => { if (m === st.length) { const q = new Int32Array(st.length * 2); q.set(st); st = q; } st[m++] = id; };
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { const K = os[2][k], J = os[1][j]; if (K < 0 || J < 0 || K >= c || J >= b) continue; const o = a * (J + b * K), q = sy * j + sz * k; for (let i = 0; i < nx; i++) { const I = os[0][i]; if (I >= 0 && I < a && Z.s[o + I] === WOLNE && !s[q + i]) s[q + i] = WOLNE; } }
    // brzeg: wolny sześcian z nieznanym sąsiadem
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, q = 1 + sy * j + sz * k; i < nx - 1; i++, q++) if (s[q] === WOLNE && (!s[q - 1] || !s[q + 1] || !s[q - sy] || !s[q + sy] || !s[q - sz] || !s[q + sz])) doloz(q);
    for (let krok = Math.ceil(metrow / h); krok > 0 && m; krok--) {
      nast = st.slice(0, m); m = 0; w = nast.length;
      for (let q = 0; q < w; q++) { const id = nast[q], k = Math.floor(id / sz), j = Math.floor((id - k * sz) / sy), i = id - k * sz - j * sy; for (let e = 0; e < 6; e++) { const d = e < 2 ? (e ? 1 : -1) : e < 4 ? (e === 3 ? sy : -sy) : e === 5 ? sz : -sz; if ((e === 0 && !i) || (e === 1 && i === nx - 1) || (e === 2 && !j) || (e === 3 && j === ny - 1) || (e === 4 && !k) || (e === 5 && k === nz - 1)) continue; if (!s[id + d]) { s[id + d] = WOLNE; doloz(id + d); } } }
    }
  }
  _bieg(id, doloz) {
    const { n, s, sy, sz } = this, [nx, ny, nz] = n; if (s[id]) return;
    const k = Math.floor(id / sz), j = Math.floor((id - k * sz) / sy), w0 = k * sz + j * sy; let a = id, b = id; while (a > w0 && !s[a - 1]) a--; while (b < w0 + nx - 1 && !s[b + 1]) b++;
    for (let q = a; q <= b; q++) s[q] = WOLNE;
    for (const [ok, d] of [[j > 0, -sy], [j < ny - 1, sy], [k > 0, -sz], [k < nz - 1, sz]]) if (ok) { let przed = true; for (let q = a + d; q <= b + d; q++) { const wolne = !s[q]; if (wolne && przed) doloz(q); przed = !wolne; } }
  }
}

/** → (x, y, z, nx, ny, nz) => czy punkt leży w wolnej przestrzeni siatki `K`. Przy ścianie: czy widzi środek wolnego sześcianu obok; z normalną pyta tylko po jej stronie. */
function wolnyW(K, B, wBryle) {
  const S = K.s, G = K.p, h = K.h, [vx, vy, vz] = K.n, sy = K.sy, sz = K.sz;
  return (x, y, z, nx = 0, ny = 0, nz = 0) => {
    const i = Math.floor((x - G[0]) / h), j = Math.floor((y - G[1]) / h), k = Math.floor((z - G[2]) / h); if (i < 0 || j < 0 || k < 0 || i >= vx || j >= vy || k >= vz) return !wBryle(x, y, z);
    const id = i + sy * j + sz * k, s = S[id]; if (s === WOLNE) return true; if (s !== SCIANA) return false;
    let prob = 0, sa = false; const wGlebi = i > 1 && j > 1 && k > 1 && i < vx - 2 && j < vy - 2 && k < vz - 2, fx = G[0] + (i + .5) * h, fy = G[1] + (j + .5) * h, fz = G[2] + (k + .5) * h, pr = nx * (fx - x) + ny * (fy - y) + nz * (fz - z);
    for (let q = 0; q < SAS.length; q += 3) {
      const a = SAS[q], b = SAS[q + 1], c = SAS[q + 2]; if (!wGlebi && (i + a < 0 || j + b < 0 || k + c < 0 || i + a >= vx || j + b >= vy || k + c >= vz)) continue;
      if (S[id + a + sy * b + sz * c] !== WOLNE) continue; sa = true; if (pr + h * (nx * a + ny * b + nz * c) < 0) continue;
      if (!B.przeciety(x, y, z, fx + a * h, fy + b * h, fz + c * h)) return true; if (++prob >= 6) return false;
    }
    if (!sa) S[id] = GLEBOKA;      // ani jednego wolnego sześcianu w pobliżu: następnym razem bez szukania
    return false;
  };
}

/**
 * `P` — { wlasne, tlo: Float32Array trójkątów, dom: [x0…z1] kawałka, komorka: [cx, cy, cz], glebokosc, n: [nx, ny, nz] korzeni kawałka,
 * h, zapas, tol, gruba, wBryle(x, y, z) — analityczna pełna bryła (kadłub), zgrubne, zgrubneTla — `wolneZgrubnie`, zapas: [x0 … z1] o ile siatka wystaje poza pudło, luzno(x, y, z) — mnożnik tolerancji }.
 */
export function wypieczKawalek(P) {
  const { dom, komorka: K, glebokosc, n: N, h, zapas, tol, gruba } = P, stat = { trojkatow: 0, cienkich: 0, ukrytych: 0, probek: 0, wartosci: 0, komorek: 0 };
  const DAL = 420, bliskie = [dom[0] - DAL, dom[1] - DAL, dom[2] - DAL, dom[3] + DAL, dom[4] + DAL, dom[5] + DAL], G = dom.map((v, i) => (i < 3 ? v - zapas[i] : v + zapas[i]));
  const wlasne = wycinek(P.wlasne, bliskie), tlo = wycinek(P.tlo, bliskie), wszystkie = new Float32Array(wlasne.length + tlo.length); wszystkie.set(wlasne); wszystkie.set(tlo, wlasne.length); stat.trojkatow = wszystkie.length / 9;
  const kostki = new Kostki(G, h), Bw = new Bvh(wszystkie), wBryle = P.wBryle ?? (() => false); kostki.sciany(wszystkie); kostki.rozlejBlisko(P.zgrubne, ZAKAMAREK);
  const wolny = wolnyW(kostki, Bw, wBryle);
  // TŁO zamyka bryły od spodu i od tyłu, ale ma własne pole. Miejsce, które jest bryłą już przez samo tło, w tym polu nie jest niczyim wnętrzem:
  // liczy się tam jak wolne, bo inaczej pole budowli mówiłoby „300 m w głąb” pod podłogą, na której budowla stoi daleko obok.
  const Bt = tlo.length ? new Bvh(tlo) : null; let wTle = () => false;
  if (Bt) { const K = new Kostki(G, h); K.sciany(tlo); K.rozlejBlisko(P.zgrubneTla, ZAKAMAREK); const w = wolnyW(K, Bt, wBryle); wTle = (x, y, z) => !w(x, y, z); }

  // ── Rodzaj ściany: lico (wolne z jednej strony), cienka (z obu), ukryta (z żadnej). Duży trójkąt dzieli się, gdy próbki się nie zgadzają. ──
  let strona = 1; const lica = [], normalne = [], cienkie = [], ukryte = [], probki = [], ODSTEP = P.odstepProbek ?? 28, wSiatce = (x, y, z) => x > G[0] && y > G[1] && z > G[2] && x < G[3] && y < G[4] && z < G[5];
  const rodzaj = (x, y, z, nx, ny, nz) => { const d = Math.min(1.5, h / 5), a = wolny(x + nx * d, y + ny * d, z + nz * d, nx, ny, nz), b = wolny(x - nx * d, y - ny * d, z - nz * d, -nx, -ny, -nz); strona = a ? 1 : -1; return a && b ? CIENKA : a || b ? LICO : UKRYTA; };
  const dziel = (q, wl, glab) => {
    let ex = q[3] - q[0], ey = q[4] - q[1], ez = q[5] - q[2], fx = q[6] - q[0], fy = q[7] - q[1], fz = q[8] - q[2], nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const pole = Math.sqrt(nx * nx + ny * ny + nz * nz); if (pole < 1e-4) return; nx /= pole; ny /= pole; nz /= pole;
    const gx = q[6] - q[3], gy = q[7] - q[4], gz = q[8] - q[5], L = [ex * ex + ey * ey + ez * ez, gx * gx + gy * gy + gz * gz, fx * fx + fy * fy + fz * fz].map(Math.sqrt), dl = Math.max(...L), m = Math.max(1, Math.min(40, Math.ceil(dl / ODSTEP)));
    let jaki = -1, zgodne = true, st = 0; const tu = [];
    for (let u = 0; u < m; u++) for (let v = 0; v < m - u; v++) for (let g = 0; g < (v < m - u - 1 ? 2 : 1); g++) {
      const a = (u + (g ? 2 / 3 : 1 / 3)) / m, b = (v + (g ? 2 / 3 : 1 / 3)) / m, x = q[0] + ex * a + fx * b, y = q[1] + ey * a + fy * b, z = q[2] + ez * a + fz * b; if (!wSiatce(x, y, z)) continue;
      const r = rodzaj(x, y, z, nx, ny, nz); if (jaki < 0) { jaki = r; st = strona; } else if (jaki !== r || (r === LICO && st !== strona)) zgodne = false; tu.push(x, y, z, r);
    }
    if (jaki < 0) { if (wl) { lica.push(...q); normalne.push(0, 0, 0); } return; }      // poza siatką: lico (dalekie, liczy się tylko odległość)
    if (zgodne || dl < 26 || glab > 9) {
      if (!zgodne) jaki = tu.some((_, i) => i % 4 === 3 && tu[i] === LICO) ? LICO : CIENKA;
      if (jaki === UKRYTA) { stat.ukrytych++; if (Bt && wl) ukryte.push(...q); return; } if (!wl) return;
      if (jaki === CIENKA) { cienkie.push(...q); stat.cienkich++; } else { lica.push(...q); if (zgodne) normalne.push(nx * st, ny * st, nz * st); else normalne.push(0, 0, 0); }
      for (let i = 0; i < tu.length; i += 4) if (tu[i + 3] === jaki) { const x = tu[i], y = tu[i + 1], z = tu[i + 2]; if (x >= dom[0] && y >= dom[1] && z >= dom[2] && x < dom[3] && y < dom[4] && z < dom[5]) probki.push(x, y, z, jaki); }
      return;
    }
    const e = L.indexOf(dl) * 3, f = (e + 3) % 9, g = (e + 6) % 9, s = [0, 1, 2].map((k) => (q[e + k] + q[f + k]) / 2);
    dziel([q[e], q[e + 1], q[e + 2], ...s, q[g], q[g + 1], q[g + 2]], wl, glab + 1); dziel([...s, q[f], q[f + 1], q[f + 2], q[g], q[g + 1], q[g + 2]], wl, glab + 1);
  };
  for (let o = 0; o < wlasne.length; o += 9) dziel(Array.from(wszystkie.subarray(o, o + 9)), true, 0);
  const Bu = Bt && ukryte.length ? new Bvh(Float32Array.from(ukryte)) : null, Bl = new Bvh(Float32Array.from(lica)), Bc = new Bvh(Float32Array.from(cienkie)); stat.probek = probki.length / 4;

  let obojetne = false;      // ostatni punkt leżał w bryle tła: jego wartość niczego nie rozstrzyga
  const F = (x, y, z) => {
    obojetne = false;
    const c = Bc.n ? Bc.odleglosc(x, y, z, 430) - gruba : 430; let l = Bl.odleglosc(x, y, z, 430);
    if (Bl.nr >= 0) {
      // najbliższy punkt w środku trójkąta: znak mówi strona, po której ten trójkąt ma wolną przestrzeń; przy krawędzi rozstrzygają sześciany
      const n = 3 * Bl.kol[Bl.nr], nx = normalne[n], ny = normalne[n + 1], nz = normalne[n + 2];
      if (Bl.srodek && l > 1e-3 && (nx || ny || nz) ? (x - Bl.x) * nx + (y - Bl.y) * ny + (z - Bl.z) * nz < 0 : !wolny(x, y, z)) { obojetne = Bt !== null && wTle(x, y, z); if (!obojetne || (Bu && Bu.odleglosc(x, y, z, 14) < 14)) l = -l; }
    } else if (!wolny(x, y, z)) { obojetne = Bt !== null && wTle(x, y, z); if (!obojetne) l = -430; }
    return Math.max(-400, Math.min(400, Math.min(l, c)));
  };
  // ── Drzewo ──
  const kr = 1 << glebokosc, sk = K.map((v) => v / kr), Lx = N[0] * kr + 1, Ly = N[1] * kr + 1; let poj = 1 << 20, kl = new Float64Array(poj).fill(-1), wa = new Float32Array(poj), kd = new Int16Array(poj).fill(BEZ_KODU), ob = new Uint8Array(poj), zaj = 0, gdzie = 0;
  const luzno = P.luzno ?? (() => 1);
  const wartosc = (i, j, k) => {
    const id = i + Lx * (j + Ly * k); let m = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & (poj - 1); while (kl[m] !== -1) { if (kl[m] === id) { gdzie = m; return wa[m]; } m = (m + 1) & (poj - 1); }
    const X = dom[0] + i * sk[0], Y = dom[1] + j * sk[1], Z = dom[2] + k * sk[2], v = F(X, Y, Z) - (luzno(X, Y, Z) >= 3 ? NAPRZOD : 0); kl[m] = id; wa[m] = v; ob[m] = obojetne ? 1 : 0; gdzie = m; if (++zaj > poj * .6) { const a = kl, b = wa, e = kd, o = ob; poj *= 2; ob = new Uint8Array(poj); kd = new Int16Array(poj).fill(BEZ_KODU); kl = new Float64Array(poj).fill(-1); wa = new Float32Array(poj); for (let q = 0; q < a.length; q++) if (a[q] !== -1) { const id2 = a[q], I = id2 % Lx, r = (id2 - I) / Lx, J = r % Ly, Kk = (r - J) / Ly; let w = (Math.imul(I, 73856093) ^ Math.imul(J, 19349663) ^ Math.imul(Kk, 83492791)) & (poj - 1); while (kl[w] !== -1) w = (w + 1) & (poj - 1); kl[w] = id2; wa[w] = b[q]; kd[w] = e[q]; ob[w] = o[q]; if (id2 === id) gdzie = w; } }
    return v;
  };
  // Ile wartość pośrednia może minąć prawdę. ZAWYŻENIE jest groźne (okręt przeskoczyłby ścianę): poza strefą styku rośnie tylko o tyle, ile odczyt
  // sam odejmuje (`kanal21.js: ostroznie`). ZANIŻENIE w wolnej przestrzeni i każda pomyłka w głębi bryły kosztuje najwyżej czas.
  const zla = (w, t, m) => (t >= 0 ? w > t + Math.min(tol * m, NAD) + (m >= 3 ? NAPRZOD : 0) + DALEJ * Math.max(0, t - 14) || w < Math.min(t - tol * m, .35 * t) : w > Math.max(t + tol * m, .3 * t) || w < t - tol * m + .8 * t);
  const narozniki = [], bity = [], kody = []; let nb = 0, podzialy = 0, liscie = 0; const bit = (b) => { if (!(nb & 7)) bity.push(0); if (b) bity[nb >> 3] |= 1 << (nb & 7); nb++; };
  const T3 = new Float32Array(27), D = DEKODER21, S3 = [0, 2, 6, 8, 18, 20, 24, 26];
  const cienkaMin = Math.min(0, -gruba + tol);
  const kom = (c, i, j, k, g, pr) => {
    stat.komorek++; const v = c.map((q) => D[q & 255]), s = kr >> g + 1; let podziel = false;
    if (g < glebokosc) {
      const m = luzno(dom[0] + (i + s) * sk[0], dom[1] + (j + s) * sk[1], dom[2] + (k + s) * sk[2]), plytko = m >= 1.6 && g === glebokosc - 1;      // poza przejściami najdrobniejsze komórki dostaje tylko cienka blacha
      // próbki na ścianach: pole ma tam mieć zero, a w cienkiej blasze wartość ujemną
      const ux = 1 / (2 * s * sk[0]), uy = 1 / (2 * s * sk[1]), uz = 1 / (2 * s * sk[2]), X = dom[0] + i * sk[0], Y = dom[1] + j * sk[1], Z = dom[2] + k * sk[2];
      for (let q = 0; q < pr.length && !podziel; q++) {
        const o = pr[q], a = 2 * (probki[o] - X) * ux, b = 2 * (probki[o + 1] - Y) * uy, e = 2 * (probki[o + 2] - Z) * uz, w = posrednia21(v, a, b, e);
        if (probki[o + 3] === CIENKA) { if (w > cienkaMin * .3 || w < -gruba - 1.6 * tol * m) podziel = true; } else if (plytko) continue; else if (w > Math.min(tol * m, NAD) || (w < -tol * m && w < (Bc.n ? Bc.odleglosc(probki[o], probki[o + 1], probki[o + 2], gruba + 1) - gruba : 0) - tol * m)) podziel = true;
      }
      if (!plytko) for (let q = 0; q < 19 && !podziel; q++) { const e = 4 * q, a = NOWE21[e + 1], b = NOWE21[e + 2], f = NOWE21[e + 3], t = wartosc(i + a * s, j + b * s, k + f * s); const w = posrednia21(v, a, b, f); if (!ob[gdzie] && zla(w, t, m) && !(t > 392 && w > 330)) podziel = true; }
      if (!podziel && !plytko && s >= 2) for (let q = 0; q < 8 && !podziel; q++) { const a = q & 1 ? 1.5 : .5, b = q & 2 ? 1.5 : .5, f = q & 4 ? 1.5 : .5, t = wartosc(i + a * s, j + b * s, k + f * s); const w = posrednia21(v, a, b, f); if (!ob[gdzie] && zla(w, t, m) && !(t > 392 && w > 330)) podziel = true; }
      bit(podziel);
    }
    if (!podziel) { liscie++; return; }
    podzialy++; for (let q = 0; q < 8; q++) T3[S3[q]] = c[q];
    for (let q = 0; q < 19; q++) { const e = 4 * q, a = NOWE21[e + 1], b = NOWE21[e + 2], f = NOWE21[e + 3], t = wartosc(i + a * s, j + b * s, k + f * s);
      // Kod punktu wybiera pierwsza komórka, która go potrzebuje. Gdy wartość pośrednia mieści się w połowie tolerancji, zostaje ona: różnica zero.
      if (kd[gdzie] === BEZ_KODU) { const w = posrednia21(v, a, b, f), pr = koduj21(w), mm = luzno(dom[0] + (i + a * s) * sk[0], dom[1] + (j + b * s) * sk[1], dom[2] + (k + f * s) * sk[2]), e1 = koduj21(t) - pr, q1 = (P.skok ?? 2) + (mm >= 1.6 ? 1 : 0); kd[gdzie] = (ob[gdzie] && w < 0 === t < 0) || !zla(w, t, mm * (P.ulamek ?? .5)) ? pr : Math.max(-127, Math.min(127, pr + Math.sign(e1) * q1 * Math.floor(Math.abs(e1) / q1 + .5))); }
      T3[NOWE21[e]] = kd[gdzie]; kody.push(kd[gdzie] & 255); }
    const t3 = Array.from(T3), pod = [[], [], [], [], [], [], [], []]; for (const o of pr) pod[(probki[o] >= dom[0] + (i + s) * sk[0] ? 1 : 0) | (probki[o + 1] >= dom[1] + (j + s) * sk[1] ? 2 : 0) | (probki[o + 2] >= dom[2] + (k + s) * sk[2] ? 4 : 0)].push(o);
    for (let d = 0; d < 8; d++) { const a = d & 1, b = d >> 1 & 1, f = d >> 2, o = a + 3 * b + 9 * f; kom([t3[o], t3[o + 1], t3[o + 3], t3[o + 4], t3[o + 9], t3[o + 10], t3[o + 12], t3[o + 13]], i + a * s, j + b * s, k + f * s, g + 1, pod[d]); }
  };
  const kosze = new Map(); for (let o = 0; o < probki.length; o += 4) { const a = Math.min(N[0] - 1, Math.floor((probki[o] - dom[0]) / K[0])), b = Math.min(N[1] - 1, Math.floor((probki[o + 1] - dom[1]) / K[1])), c = Math.min(N[2] - 1, Math.floor((probki[o + 2] - dom[2]) / K[2])), id = c + N[2] * (b + N[1] * a); if (!kosze.has(id)) kosze.set(id, []); kosze.get(id).push(o); }
  for (let a = 0; a < N[0]; a++) for (let b = 0; b < N[1]; b++) for (let c = 0; c < N[2]; c++) {
    const w = []; for (let d = 0; d < 8; d++) w.push(koduj21(wartosc((a + (d & 1)) * kr, (b + (d >> 1 & 1)) * kr, (c + (d >> 2)) * kr)));
    for (const q of w) narozniki.push(q & 255); kom(w, a * kr, b * kr, c * kr, 0, kosze.get(c + N[2] * (b + N[1] * a)) ?? []);
  }
  stat.wartosci = zaj;
  return { narozniki: Uint8Array.from(narozniki), bity: Uint8Array.from(bity), nb, kody: Uint8Array.from(kody), podzialy, liscie, stat };
}

/**
 * Tabela kodów na punktach siatki jednego pola (adresowanie otwarte): sąsiednie komórki mają wspólne narożniki, a plik podaje je raz.
 * `ile` — ile różnych punktów się pojawi.
 */
class Punkty21 {
  constructor(ile) { let n = 1024; while (n < ile * 1.7) n *= 2; this.maska = n - 1; this.klucze = new Float64Array(n).fill(-1); this.kody = new Uint8Array(n); this.gdzie = 0; }
  /** Czy punkt już jest; `gdzie` — jego miejsce albo miejsce wolne dla niego. */
  jest(i, j, k) {
    const id = i + 65536 * (j + 65536 * k), K = this.klucze, M = this.maska;
    let m = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & M;
    while (K[m] !== -1) { if (K[m] === id) { this.gdzie = m; return true; } m = (m + 1) & M; }
    this.gdzie = m; this.id = id; return false;
  }
  wpisz(kod) { this.klucze[this.gdzie] = this.id; this.kody[this.gdzie] = kod; }
}

/**
 * Łączy kawałki (w kolejności x) w jedno pole pliku. Kawałek podaje drzewo w głąb i pełne kody 19 punktów każdego podziału; plik ma komórki
 * poziomami i każdy punkt raz, jako różnicę od wartości pośredniej (`odczytajDrzewa`).
 */
export function polaczKawalki(nazwa, { od, komorka, n, glebokosc, ...reszta }, lista) {
  const kr = 1 << glebokosc, [n0, n1, n2] = n, P = new Punkty21((n0 + 1) * (n1 + 1) * (n2 + 1) + lista.reduce((s, q) => s + 19 * q.podzialy, 0)), S3 = [0, 2, 6, 8, 18, 20, 24, 26];
  // komórki kawałków → drzewo w pamięci: na każdym poziomie { miejsce, narożniki, podział, 19 kodów }
  const korzenie = []; let i0 = 0;
  for (const q of lista) {
    let ib = 0, ik = 0; const nx = q.narozniki.length / (8 * n1 * n2);
    const czytaj = (c, x, y, z, g) => {
      const w = { x, y, z, c, k: null, d: null }; if (g === glebokosc || !(q.bity[ib >> 3] >> (ib++ & 7) & 1)) return w;
      const s = kr >> g + 1, T = new Uint8Array(27); w.k = q.kody.subarray(ik, ik += 19); for (let d = 0; d < 8; d++) T[S3[d]] = c[d]; for (let r = 0; r < 19; r++) T[NOWE21[4 * r]] = w.k[r];
      w.d = []; for (let d = 0; d < 8; d++) { const a = d & 1, b = d >> 1 & 1, f = d >> 2, t = a + 3 * b + 9 * f; w.d.push(czytaj([T[t], T[t + 1], T[t + 3], T[t + 4], T[t + 9], T[t + 10], T[t + 12], T[t + 13]], x + a * s, y + b * s, z + f * s, g + 1)); }
      return w;
    };
    for (let a = 0, r = 0; a < nx; a++) for (let b = 0; b < n1; b++) for (let c = 0; c < n2; c++, r++) korzenie.push(czytaj(Array.from(q.narozniki.subarray(8 * r, 8 * r + 8)), (i0 + a) * kr, b * kr, c * kr, 0));
    i0 += nx;
  }
  const N = new Uint8Array((n0 + 1) * (n1 + 1) * (n2 + 1)), bity = [], reszty = []; let nb = 0, podzialy = 0, liscie = 0;
  for (const w of korzenie) for (let d = 0; d < 8; d++) if (!P.jest(w.x + (d & 1) * kr, w.y + (d >> 1 & 1) * kr, w.z + (d >> 2) * kr)) P.wpisz(w.c[d]);
  for (let i = 0, q = 0; i <= n0; i++) for (let j = 0; j <= n1; j++) for (let k = 0, a = 0; k <= n2; k++) { P.jest(i * kr, j * kr, k * kr); const c = P.kody[P.gdzie]; N[q++] = c - a & 255; a = c; }
  let poziom = korzenie; for (let g = 0; poziom.length; g++) {
    const s = kr >> g + 1, dalej = [];
    for (const w of poziom) {
      if (g < glebokosc) { if (!(nb & 7)) bity.push(0); if (w.k) bity[nb >> 3] |= 1 << (nb & 7); nb++; }
      if (!w.k) { liscie++; continue; }
      podzialy++; const v = Float32Array.from({ length: 8 }, (_, d) => { P.jest(w.x + (d & 1) * 2 * s, w.y + (d >> 1 & 1) * 2 * s, w.z + (d >> 2) * 2 * s); return DEKODER21[P.kody[P.gdzie]]; });
      for (let r = 0; r < 19; r++) { const a = NOWE21[4 * r + 1], b = NOWE21[4 * r + 2], c = NOWE21[4 * r + 3]; if (P.jest(w.x + a * s, w.y + b * s, w.z + c * s)) continue; P.wpisz(w.k[r]); reszty.push(w.k[r] - koduj21(posrednia21(v, a, b, c)) & 255); }
      for (const d of w.d) dalej.push(d);
    }
    poziom = dalej;
  }
  return { naglowek: { nazwa, ...reszta, od, komorka, n, glebokosc, bity: nb, reszty: reszty.length, podzialy, liscie }, dane: Buffer.concat([Buffer.from(N), Buffer.from(bity), Buffer.from(reszty)]) };
}
