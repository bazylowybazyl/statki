// TOR SZYBKIEGO RUCHU: przygotowanie siatek pod kartę (czyste, bez three): pula średnich i dalekich modeli, wstęga na horyzont,
// mapa cienia Słońca i linie świetlne tunelu. Liczone raz przy wczytaniu, na procesorze.
const L = 1892, POL = L / 2;
const kodV = (g, v) => g.kol[v * 4 + 3] / 65535;
/** Moc świecącej powierzchni według słownika kodów ringu (`materialTarasow`): 0 dla kodów, które nie świecą. */
export const mocKodu = (kod) => (kod <= .55 ? 0 : (kod >= .77 ? 1.89 : .64) + (kod >= .98 ? 1.05 : 0));

// ── Pula: siatki rozpisane na narożniki w dwóch wspólnych buforach; część to zakres [od, od + ile) ──
/** Normalna → jedna liczba całkowita (ośmiościan, 11 + 11 bitów), dokładna we float32. */
export function spakujNormalna(x, y, z) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, v = y / s;
  if (z < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1), b = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; v = b; }
  return Math.round((u * .5 + .5) * 2047) * 2048 + Math.round((v * .5 + .5) * 2047);
}

/** Łuna lamp w ośmiu bitach: pierwiastek, bo w ciemnych miejscach oko widzi drobne różnice. Wartość w siatce to natężenie / 4. */
export const spakujLune = (v) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v))) * 255);
/**
 * lista: [{ klucz, g, luna? }] → { a: Float32 × 4 (pozycja, normalna), b: Uint32 × 2 (barwa 3 × unorm16, kod i łuna po 8 bitów), zakres: { klucz: [od, ile] }, max }.
 * `luna` — czwarta składowa normalnej niesie wypiek lamp (części miasta A); w pozostałych jest zerem.
 */
export function zbudujPule(lista) {
  let n = 0; for (const q of lista) n += q.g.idx.length;
  const a = new Float32Array(Math.max(1, n) * 4), b = new Uint32Array(Math.max(1, n) * 2), zakres = {}; let o = 0, max = 0;
  for (const { klucz, g, luna = false } of lista) {
    zakres[klucz] = [o, g.idx.length]; max = Math.max(max, g.idx.length);
    for (let i = 0; i < g.idx.length; i++, o++) {
      const v = g.idx[i];
      a[o * 4] = g.pos[v * 3]; a[o * 4 + 1] = g.pos[v * 3 + 1]; a[o * 4 + 2] = g.pos[v * 3 + 2];
      a[o * 4 + 3] = spakujNormalna(g.nor[v * 4], g.nor[v * 4 + 1], g.nor[v * 4 + 2]);
      b[o * 2] = g.kol[v * 4] | g.kol[v * 4 + 1] << 16; b[o * 2 + 1] = (g.kol[v * 4 + 2] | Math.round(g.kol[v * 4 + 3] / 257) << 16 | (luna ? spakujLune(g.nor[v * 4 + 3] / 32767) : 0) << 24) >>> 0;
    }
  }
  return { a, b, zakres, max };
}

// ── Mapa cienia: najwyższy punkt części na promieniu Słońca, w rzucie na płaszczyznę z = 0 wzdłuż światła ──
export const CIEN = Object.freeze({ x0: -1250, y0: -5480, krok: 7, nx: 640, ny: 1224, pusto: -20000 });      // Y od −5480 (dolny pas) do +3088
/** Najwięcej warstw mapy: numer własnej i poprzedniej jadą w jednej liczbie (`warstwa + WARSTW · (poprzednia + 1)`). */
export const WARSTW = 128;
/** `sx`, `sy` — przesunięcie rzutu na metr wysokości (Lx / Lz, Ly / Lz). Punkt P leży na promieniu (x − sx·z, y − sy·z). */
export function mapaCienia(siatki, sx, sy, cel = new Float32Array(CIEN.nx * CIEN.ny)) {
  const { x0, y0, krok, nx, ny } = CIEN; cel.fill(CIEN.pusto);
  const X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
  for (const g of siatki) for (let t = 0; t < g.idx.length; t += 3) {
    for (let k = 0; k < 3; k++) { const v = g.idx[t + k] * 3, z = g.pos[v + 2]; X[k] = (g.pos[v] - sx * z - x0) / krok; Y[k] = (g.pos[v + 1] - sy * z - y0) / krok; Z[k] = z; }
    const d = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]);
    // trójkąt oglądany z boku (słup, lina) i tak zostawia ślad: co najmniej jeden teksel na linii krawędzi
    const i0 = Math.max(0, Math.floor(Math.min(X[0], X[1], X[2]))), i1 = Math.min(nx - 1, Math.floor(Math.max(X[0], X[1], X[2])));
    const j0 = Math.max(0, Math.floor(Math.min(Y[0], Y[1], Y[2]))), j1 = Math.min(ny - 1, Math.floor(Math.max(Y[0], Y[1], Y[2])));
    if (Math.abs(d) < .02) continue;
    const zapas = Math.min(.5, .35 / Math.sqrt(Math.abs(d)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = i + .5 - X[0], py = j + .5 - Y[0], u = (px * (Y[2] - Y[0]) - (X[2] - X[0]) * py) / d, v = ((X[1] - X[0]) * py - px * (Y[1] - Y[0])) / d;
      if (u < -zapas || v < -zapas || u + v > 1 + zapas) continue;
      const z = Z[0] + (Z[1] - Z[0]) * Math.min(1, Math.max(0, u)) + (Z[2] - Z[0]) * Math.min(1, Math.max(0, v)), o = j * nx + i;
      if (z > cel[o]) cel[o] = z;
    }
  }
  return cel;
}
/** Ile Słońca dochodzi do punktu (0 albo 1), wzór z shadera bez wygładzenia. */
export function slonceZMapy(mapa, sx, sy, x, y, z, zapas = 9) {
  const i = Math.floor((x - sx * z - CIEN.x0) / CIEN.krok), j = Math.floor((y - sy * z - CIEN.y0) / CIEN.krok);
  return i < 0 || j < 0 || i >= CIEN.nx || j >= CIEN.ny || mapa[j * CIEN.nx + i] <= z + zapas ? 1 : 0;
}

// ── Cień na czołach miast: mapa głębi widziana ze Słońca ──
/** Środkowa część czoła ma własną, dokładniejszą warstwę: |y| do tej granicy [m]. */
export const SRODEK_CZOLA = 5600;
/**
 * Dwie warstwy jednego czoła w tym samym układzie co `CIEN` (640 × 1040): dokładna dla środka i cała. `L` — kierunek ku Słońcu w osiach
 * toru. → [{ u, v, dane }]: teksel = (P · v.xyz + v.w, P · u.xyz + u.w), wartość = najdalszy ku Słońcu punkt P · L [m].
 */
export function mapyCzola(siatki, L, polowka = (x) => x) {
  const { nx, ny } = CIEN, norma = (a) => { const d = Math.hypot(...a) || 1; return a.map((q) => q / d); }, il = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  L = norma(L); const u = norma(il(Math.abs(L[2]) > .98 ? [1, 0, 0] : [0, 0, 1], L)), v = il(L, u), pud = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const g of siatki) for (let k = 0; k < 3; k++) { pud[k] = Math.min(pud[k], g.pudlo[k]); pud[k + 3] = Math.max(pud[k + 3], g.pudlo[k + 3]); }
  return [SRODEK_CZOLA + 700, Infinity].map((granica) => {
    const p = pud.slice(); p[1] = Math.max(p[1], -granica); p[4] = Math.min(p[4], granica); let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let i = 0; i < 8; i++) { const q = [p[i & 1 ? 3 : 0], p[i & 2 ? 4 : 1], p[i & 4 ? 5 : 2]], a = dot(q, u), b = dot(q, v); a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const sa = (ny - 4) / (a1 - a0), sb = (nx - 4) / (b1 - b0), U = [...u.map((q) => q * sa), 2 - a0 * sa], V = [...v.map((q) => q * sb), 2 - b0 * sb], pole = new Float32Array(nx * ny).fill(CIEN.pusto), X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
    for (const g of siatki) for (let t = 0; t < g.idx.length; t += 3) {
      for (let k = 0; k < 3; k++) { const i = g.idx[t + k] * 3, x = g.pos[i], y = g.pos[i + 1], z = g.pos[i + 2]; Y[k] = x * U[0] + y * U[1] + z * U[2] + U[3]; X[k] = x * V[0] + y * V[1] + z * V[2] + V[3]; Z[k] = x * L[0] + y * L[1] + z * L[2]; }
      const d = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(d) < .01) continue;
      const i0 = Math.max(0, Math.floor(Math.min(X[0], X[1], X[2]))), i1 = Math.min(nx - 1, Math.floor(Math.max(X[0], X[1], X[2]))), j0 = Math.max(0, Math.floor(Math.min(Y[0], Y[1], Y[2]))), j1 = Math.min(ny - 1, Math.floor(Math.max(Y[0], Y[1], Y[2]))), zapas = Math.min(.5, .3 / Math.sqrt(Math.abs(d)));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = i + .5 - X[0], py = j + .5 - Y[0], a = (px * (Y[2] - Y[0]) - (X[2] - X[0]) * py) / d, b = ((X[1] - X[0]) * py - px * (Y[1] - Y[0])) / d; if (a < -zapas || b < -zapas || a + b > 1 + zapas) continue;
        const z = Z[0] + (Z[1] - Z[0]) * Math.min(1, Math.max(0, a)) + (Z[2] - Z[0]) * Math.min(1, Math.max(0, b)), o = j * nx + i; if (z > pole[o]) pole[o] = z;
      }
    }
    return { u: U, v: V, dane: Uint16Array.from(pole, polowka) };
  });
}
/** Kopia siatki przesunięta w pionie o `dz(x)`: przęsła zejścia stoją na różnych wysokościach, a ich szyna główna jest wygięta. */
export function siatkaNaWysokosci(g, dz) {
  const pos = g.pos.slice(); for (let i = 0; i < pos.length; i += 3) pos[i + 2] += dz(pos[i]);
  return { ...g, pos };
}

// ── Uchwyty platformy: palce to osobne bryły w siatce, więc można je odchylić bez drugiego modelu ──
/** Czwarta składowa normalnej palca to odległość jego zawiasu od osi platformy w tej mierze [m], ze znakiem strony (+ kosmos). */
export const ZAWIAS = 600;
/**
 * Znakuje wierzchołki palców platformy i oddaje { palce, kosmos, planeta } — liczbę palców i wysokość zawiasów po obu stronach [m]
 * albo null, gdy model ich nie ma. Zawias każdego palca leży w jego własnym gnieździe, bo skrzydło zwęża się ku ogonowi. Płaszczki mają ten sam kształt w różnej skali
 * (`g` w `platformy.py`, tu odczytana z pudła), więc jedne progi pasują do Atlasa i do małych. Małe nie mają drugiej siatki na
 * podniesione palce: na pasach bocznych jadą zamknięte, a otwiera je tylko egzemplarz gracza (`zrodloAtrybuty`).
 */
export function znakujPalce(g) {
  const P = g.pudlo, m = Math.sqrt((P[3] - P[0]) * (P[4] - P[1]) / (1850 * 828)), dno = P[2];
  const n = g.pos.length / 3, oj = new Int32Array(n).map((_, i) => i), kl = new Map(), korzen = (i) => { while (oj[i] !== i) i = oj[i] = oj[oj[i]]; return i; }, lacz = (a, b) => { oj[korzen(a)] = korzen(b); };
  for (let i = 0; i < n; i++) { const k = `${Math.round(g.pos[i * 3] * 16)},${Math.round(g.pos[i * 3 + 1] * 16)},${Math.round(g.pos[i * 3 + 2] * 16)}`, j = kl.get(k); if (j === undefined) kl.set(k, i); else lacz(i, j); }
  for (let t = 0; t < g.idx.length; t += 3) { lacz(g.idx[t], g.idx[t + 1]); lacz(g.idx[t], g.idx[t + 2]); }
  const bryly = new Map(); for (let i = 0; i < n; i++) { const k = korzen(i); let b = bryly.get(k); if (!b) bryly.set(k, b = { w: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); b.w.push(i); for (let q = 0; q < 3; q++) { b.lo[q] = Math.min(b.lo[q], g.pos[i * 3 + q]); b.hi[q] = Math.max(b.hi[q], g.pos[i * 3 + q]); } }
  const waskie = [...bryly.values()].filter((b) => b.hi[0] - b.lo[0] < 120 * m && (b.lo[1] > 112 * m || b.hi[1] < -112 * m)), srodki = [];
  for (const b of waskie) if (b.hi[2] > dno + 318 * m && b.hi[2] - b.lo[2] > 40 * m) { const s = Math.sign(b.lo[1]), x = (b.lo[0] + b.hi[0]) / 2; if (!srodki.some((q) => q.s === s && Math.abs(q.x - x) < 70 * m)) srodki.push({ s, x }); }
  if (!srodki.length) return null;
  const wynik = { palce: srodki.length }, stopy = { 1: [0, 0], '-1': [0, 0] };
  for (const c of srodki) {
    const jego = waskie.filter((b) => Math.sign(b.lo[1]) === c.s && Math.abs((b.lo[0] + b.hi[0]) / 2 - c.x) < 60 * m && b.hi[2] > dno + 118 * m), dol = jego.filter((b) => b.hi[2] - b.lo[2] > 60 * m && b.hi[0] - b.lo[0] > 40 * m).sort((a, b) => a.lo[2] - b.lo[2])[0]; if (!dol) continue;
    let y = 0, z = 0, ile = 0; for (const i of dol.w) if (g.pos[i * 3 + 2] < dol.lo[2] + 25 * m) { y += g.pos[i * 3 + 1]; z += g.pos[i * 3 + 2]; ile++; }
    stopy[c.s][0] += z / ile; stopy[c.s][1]++;
    for (const b of jego) for (const i of b.w) g.nor[i * 4 + 3] = Math.round(y / ile / ZAWIAS * 32767);
  }
  wynik.kosmos = stopy[1][0] / Math.max(1, stopy[1][1]); wynik.planeta = stopy[-1][0] / Math.max(1, stopy[-1][1]);
  return wynik;
}

// ── Wstęga: przęsło widziane wzdłuż toru to jego rzut na przekrój, bo setki następnych zasłaniają każdy prześwit ──
/**
 * Siatki przęsła → jedna siatka wyciągnięta wzdłuż X: pasy przekroju co `kol` metrów, w każdym zajęte przedziały wysokości
 * z barwą średnią (światło okien i lamp dolicza się do barwy). Zwykle 40–120 trójkątów.
 */
export function wstega(siatki, kol = 200, wiersz = 60, gora = 2100, y0 = -3000) {
  const nk = Math.ceil((3000 - y0) / kol), z0 = -2400, nw = Math.ceil((gora - z0) / wiersz), pole = new Float64Array(nk * nw), rgb = new Float64Array(nk * nw * 3), wzdluz = new Uint16Array(nk * nw);
  for (const g of siatki) for (let t = 0; t < g.idx.length; t += 3) {
    const [a, b, c] = [g.idx[t], g.idx[t + 1], g.idx[t + 2]], P = (v, k) => g.pos[v * 3 + k];
    const e = [0, 1, 2].map((k) => P(b, k) - P(a, k)), f = [0, 1, 2].map((k) => P(c, k) - P(a, k)), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], S = Math.hypot(...n) / 2;
    if (!(S > 0)) continue;
    const kod = kodV(g, a), swieci = mocKodu(kod), szyba = Math.abs(kod - .35) < .03, m = swieci || 1, ile = Math.max(1, Math.min(400, Math.ceil(S / (wiersz * wiersz * .5)))), w = S / ile;
    for (let i = 0; i < ile; i++) {                                    // próbki rozłożone równo po trójkącie (ciąg R2)
      let u = (.5 + i * .7548776662) % 1, v = (.5 + i * .5698402909) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const k = Math.floor((P(a, 1) + e[1] * u + f[1] * v - y0) / kol), r = Math.floor((P(a, 2) + e[2] * u + f[2] * v - z0) / wiersz);
      if (k < 0 || r < 0 || k >= nk || r >= nw) continue;
      const o = k * nw + r; pole[o] += w; wzdluz[o] |= 1 << Math.max(0, Math.min(15, Math.floor((P(a, 0) + e[0] * u + f[0] * v + POL) / L * 16)));
      for (let q = 0; q < 3; q++) rgb[o * 3 + q] += w * (szyba ? [.11, .075, .05][q] : g.kol[a * 4 + q] / 65535 * m);
    }
  }
  const prog = L * wiersz * .012, pos = [], nor = [], kolory = [], idx = [];
  const czworokat = (p, n, c) => { const o = pos.length / 3; for (const q of p) { pos.push(...q); nor.push(...n.map((v) => Math.round(v * 32767)), 0); kolory.push(...c.map((v) => Math.round(Math.min(1, v) * 65535)), 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const przedzialy = Array.from({ length: nk }, (_, k) => {
    const wyn = []; let od = -1, pusto = 0;
    for (let r = 0; r <= nw; r++) {
      const jest = r < nw && pole[k * nw + r] > prog;
      if (jest) { if (od < 0) od = r; pusto = 0; } else if (od >= 0 && (++pusto > 2 || r >= nw - 1)) { wyn.push([od, r - pusto + 1]); od = -1; pusto = 0; }
    }
    return wyn;
  });
  const barwa = (k, od, po) => { let S = 0; const c = [0, 0, 0]; for (let r = od; r < po; r++) { const o = k * nw + r; S += pole[o]; for (let q = 0; q < 3; q++) c[q] += rgb[o * 3 + q]; } return c.map((v) => v / Math.max(S, 1e-9)); };
  for (let k = 0; k < nk; k++) for (const [od, po] of przedzialy[k]) {
    const c = barwa(k, od, po), x = POL; let ya = y0 + k * kol, yb = ya + kol, za = z0 + od * wiersz, zb = z0 + po * wiersz;
    if (po - od === 1 && wzdluz[k * nw + od] === 0xffff && pole[k * nw + od] < L * 160) {       // lina albo rura wzdłuż toru: prawdziwa grubość, nie cała komórka
      const g = pole[k * nw + od] / L / 6.2, y = (ya + yb) / 2, z = (za + zb) / 2; ya = y - g; yb = y + g; za = z - g; zb = z + g;
    }
    czworokat([[-x, ya, zb], [x, ya, zb], [x, yb, zb], [-x, yb, zb]], [0, 0, 1], c); czworokat([[-x, yb, za], [x, yb, za], [x, ya, za], [-x, ya, za]], [0, 0, -1], c);
    // boki tylko tam, gdzie sąsiednia kolumna ich nie zasłania
    for (const [s, y] of [[-1, ya], [1, yb]]) {
      let a = za, b = zb; for (const [p, q] of przedzialy[k + s] ?? []) { const sa = z0 + p * wiersz, sb = z0 + q * wiersz; if (sa <= a && sb > a) a = Math.min(b, sb); if (sb >= b && sa < b) b = Math.max(a, sa); }
      if (b - a > 1) czworokat(s > 0 ? [[-x, y, b], [x, y, b], [x, y, a], [-x, y, a]] : [[-x, y, a], [x, y, a], [x, y, b], [-x, y, b]], [0, s, 0], c);
    }
  }
  const g = { pos: Float32Array.from(pos), nor: Int16Array.from(nor), kol: Uint16Array.from(kolory), uv: null, idx: Uint16Array.from(idx), n: pos.length / 3, trojkaty: idx.length / 3 };
  g.pudlo = [-POL, y0, z0, POL, y0 + nk * kol, z0 + nw * wiersz]; return g;
}

// ── Światło tunelu: linie wzdłuż X wzięte z samych brył (wszystko, co świeci) i z lamp ogólnych modułu ──
export const LINIE_TUNELU = 18;
/**
 * → { linie: [{ y, z, ny, nz, rgb, szer, x, pol }], tlo: [r, g, b] }. `rgb` — jasność powierzchni, `szer` — jej szerokość w przekroju
 * po uśrednieniu wzdłuż przęsła [m]; `pol` — pół długości lampy (∞ = 1e6, linia ciągła); `tlo` — światło odbite od ścian.
 * Lampy ogólne nie mają odbicia: w polerowanej posadzce widać tylko prawdziwe wstęgi i listwy.
 */
export function linieTunelu(siatki, lampy = [], ile = LINIE_TUNELU, okno = 170) {
  const grupy = new Map(); let S = 0; const suma = [0, 0, 0];
  for (const g of siatki) for (let t = 0; t < g.idx.length; t += 3) {
    const a = g.idx[t], b = g.idx[t + 1], c = g.idx[t + 2], P = (v, k) => g.pos[v * 3 + k], e = [0, 1, 2].map((k) => P(b, k) - P(a, k)), f = [0, 1, 2].map((k) => P(c, k) - P(a, k));
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], d = Math.hypot(...n); if (!(d > 0)) continue;
    const pole = d / 2, kod = kodV(g, a), m = mocKodu(kod); S += pole;
    if (Math.abs(kod - .35) < .03 && Math.abs(n[2] / d) < .6) for (let q = 0; q < 3; q++) suma[q] += pole * [.13, .075, .038][q];      // okna: średnia `mapaBiurTN`
    if (!m) continue;
    const y = (P(a, 1) + P(b, 1) + P(c, 1)) / 3, z = (P(a, 2) + P(b, 2) + P(c, 2)) / 3, ny = n[1] / d, nz = n[2] / d, klucz = `${Math.round(y / okno)},${Math.round(z / okno)},${Math.round(ny * 1.3)},${Math.round(nz * 1.3)}`;
    let q = grupy.get(klucz); if (!q) grupy.set(klucz, q = { pole: 0, y: 0, z: 0, ny: 0, nz: 0, rgb: [0, 0, 0] });
    q.pole += pole; q.y += y * pole; q.z += z * pole; q.ny += ny * pole; q.nz += nz * pole; for (let k = 0; k < 3; k++) { const v = g.kol[a * 4 + k] / 65535 * m * pole; q.rgb[k] += v; suma[k] += v; }
  }
  // lampa nad otworem w stropie świeci dopiero z otworu: nad nim zasłania ją strop, a tu ścian nie liczymy
  const linie = lampy.map((l) => ({ y: l.y, z: Math.abs(l.y) < 900 ? Math.min(l.z, 865) : l.z, odbicie: 0, gasnie: l.kierunek[2] > .5 ? 1 / 650 : Math.abs(l.y) < 900 && l.z > 1000 ? -1 : 0,      // lampa od podłogi: jej światło zasłaniają pomosty i szyny; −1: lampa nad studnią
    ny: l.kierunek[1], nz: l.kierunek[2], rgb: l.barwa.map((v) => v * l.moc), szer: l.rozmiar[1], x: l.x, pol: l.rozmiar[0] >= 1690 ? 1e6 : l.rozmiar[0] / 2, lampa: true }));
  for (const l of linie) for (let k = 0; k < 3; k++) suma[k] += l.rgb[k] * l.szer * (l.pol > 1e5 ? L : l.pol * 2) * .45;      // reszta gaśnie w torze i na okręcie, zanim się odbije
  const lum = (q) => q.rgb[0] * .2126 + q.rgb[1] * .7152 + q.rgb[2] * .0722;
  const wlasne = [...grupy.values()].sort((a, b) => lum(b) - lum(a)).slice(0, Math.max(0, ile - linie.length)).map((q) => {
    const dl = Math.hypot(q.ny, q.nz), zwrot = dl / q.pole > .35;      // świeci w jedną stronę albo (rura, listwa z obu stron) dookoła
    return { y: q.y / q.pole, z: q.z / q.pole, ny: zwrot ? q.ny / dl : 0, nz: zwrot ? q.nz / dl : 0, rgb: q.rgb.map((v) => v / q.pole), szer: q.pole / L, x: 0, pol: 1e6, odbicie: 1, gasnie: 0 };
  });
  return { linie: [...linie, ...wlasne], tlo: suma.map((v) => v / Math.max(S, 1)) };
}

/**
 * Zestaw linii dla rzeczy, które jadą przez wnętrze z wypieczoną łuną (rura, komora, tunel pod miastem A). Ściany mają światło z wypieku, a tam wstęgi świecą
 * `moc` razy mocniej, niż pokazuje je ekran (`MOC_WYPIEKU` w `tor21-lewa-gry.mjs`), więc szyny i okręty dostają tyle samo; odbicie w polerowanej tafli zostaje jak na ekranie.
 * `wyzej` — [m] o ile podnieść linie: komory mają wysokości ringu, a materiał liczy światło od osi toru.
 */
export function linieWnetrza(siatki, moc = 6, okno = 260, wyzej = 0) {
  const q = linieTunelu(siatki, [], LINIE_TUNELU, okno);
  return { linie: q.linie.map((l) => ({ ...l, z: l.z + wyzej, rgb: l.rgb.map((v) => v * moc), odbicie: 1 / moc })), tlo: q.tlo.map((v) => v * moc * .5) };
}
/** Ta sama siatka z odwróconą kolejnością narożników: część postawiona w lustrze (`x` → −`x`) zostaje przodem do oka. */
export function indeksLustra(idx) { const w = idx.slice(); for (let i = 0; i + 2 < w.length; i += 3) { const a = w[i + 1]; w[i + 1] = w[i + 2]; w[i + 2] = a; } return w; }

/**
 * Główny rytm wsporników w prześwitach między klingami: { okres [m], sila 0…1 }. Wsporniki to bryły, nie rysunek, więc przy prędkości,
 * przy której klatka przejeżdża ponad pół okresu, materiał ściemnia je zamiast uśredniać (reguła `rozmycie-ruchu`, 250–1000 m).
 */
export function rytmPrzeswitu(g, n = 96) {
  const h = new Float64Array(n); let S = 0, naj = { okres: 0, sila: 0 };
  for (let t = 0; t < g.idx.length; t += 3) {
    const a = g.idx[t] * 3, b = g.idx[t + 1] * 3, c = g.idx[t + 2] * 3, p = g.pos, y = (p[a + 1] + p[b + 1] + p[c + 1]) / 3, z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3; if (z > -430 || !(y > -1420 && y < -470 || y > 540 && y < 1405)) continue;
    const w = Math.abs((p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[c] - p[a]) * (p[b + 1] - p[a + 1])) / 2, x0 = Math.min(p[a], p[b], p[c]), x1 = Math.max(p[a], p[b], p[c]), ile = Math.max(1, Math.ceil((x1 - x0) / 20)); S += w;
    for (let i = 0; i < ile; i++) h[Math.min(n - 1, Math.max(0, Math.floor((x0 + (x1 - x0) * (i + .5) / ile + POL) / L * n)))] += w / ile;
  }
  for (let k = 1; S > 0 && k <= 7; k++) { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += h[i] * Math.cos(2 * Math.PI * k * i / n); b += h[i] * Math.sin(2 * Math.PI * k * i / n); } const sila = Math.min(1, Math.hypot(a, b) / S * 2); if (sila > naj.sila) naj = { okres: L / k, sila }; }
  return naj;
}

/** Średnia barwa siatki ważona polem (narzędzia i testy zgodności poziomów). */
export function sredniaBarwa(g) {
  let S = 0; const c = [0, 0, 0];
  for (let t = 0; t < g.idx.length; t += 3) {
    const [a, b, d] = [g.idx[t] * 3, g.idx[t + 1] * 3, g.idx[t + 2] * 3], p = g.pos, e = [0, 1, 2].map((k) => p[b + k] - p[a + k]), f = [0, 1, 2].map((k) => p[d + k] - p[a + k]);
    const w = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2; S += w; for (let k = 0; k < 3; k++) c[k] += w * g.kol[g.idx[t] * 4 + k] / 65535;
  }
  return c.map((v) => v / Math.max(S, 1e-9));
}
