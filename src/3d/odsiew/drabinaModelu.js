// DRABINA MODELU: z jednej siatki robi kilka coraz prostszych i tnie każdą na grupy po najwyżej 128 trójkątów. Czysty JS bez three i strony; `meshoptimizer`
// podaje ten, kto woła (narzędzie w Node albo wątek poboczny).
//
// Wierzchołki zostają te same co w modelu: poziom to tylko nowa lista indeksów, więc barwy, okna i światła przechodzą bez zmian. Upraszcza się KSZTAŁT:
// drobiazg mniejszy niż błąd poziomu znika cały, gęsta krzywizna traci podziały. Trójkąty `stale` (okna, szyldy, ekrany) nie zmieniają się nigdy.
//
// BRYŁA DALEKA (`srednia` w modelu): od błędu `DRABINA.daleka` ściana i okna to już jedna powierzchnia. Model skleja się po samym położeniu i upraszcza bez względu
// na to, co jest czym, a każdy trójkąt dostaje średnią z tego, co zastąpił. Od błędu `DRABINA.pudla` dom składa się z kilku pudeł, jeśli to mniej trójkątów. To jedyne poziomy z nowymi wierzchołkami (`dodatki`, numery od liczby wierzchołków modelu).
//
// Grupa ma dwa progi w metrach jak w `poziomy.js`: rysuje się, gdy blad ≤ t < rodzic, gdzie t to błąd dopuszczalny w odległości, z której patrzy oko.
import { BEZ_RODZICA, TROJKATY } from './poziomy.js';

/** Pierwszy błąd [m], mnożnik między poziomami, a poziom, który zdejmuje mniej niż 1 − `zysk` trójkątów, nie powstaje. */
export const DRABINA = Object.freeze({ pierwszy: 0.012, krok: 1.7, zysk: 0.86, wagaNormalnej: 0.02, daleka: 1.16, sklej: 0.05, pudla: 1.9 });

const trojkatow = (I) => I.length / 3;

/** Indeksy w porządku grup i ich zakresy. Grupy są zwarte w przestrzeni, bo karta odrzuca je całe. */
function potnij({ C }, I, pol) {
  if (trojkatow(I) <= TROJKATY) return { I, zakresy: [[0, trojkatow(I)]] };
  const g = C.buildMeshletsSpatial(I, pol, 3, 255, TROJKATY >> 1, TROJKATY, 0.5), wy = new Uint32Array(I.length), zakresy = [];
  let k = 0;
  for (let i = 0; i < g.meshletCount; i++) {
    const m = C.extractMeshlet(g, i), od = k / 3;
    for (const t of m.triangles) wy[k++] = m.vertices[t];
    zakresy.push([od, m.triangles.length / 3]);
  }
  if (k !== I.length) throw new Error(`podział zgubił trójkąty: ${k / 3} z ${trojkatow(I)}`);
  return { I: wy, zakresy };
}

/** Kula i stożek normalnych grupy: { kula: [x, y, z, r], stozek: [x, y, z, próg] }. Próg 1 — grupa patrzy na wszystkie strony. */
function obwiednia({ C }, I, od, ile, pol) {
  const b = C.computeClusterBounds(I.subarray(3 * od, 3 * (od + ile)), pol, 3);
  return { kula: [b.centerX, b.centerY, b.centerZ, b.radius], stozek: [b.coneAxisX, b.coneAxisY, b.coneAxisZ, b.coneCutoff] };
}

/** Kwadrat odległości punktu od trójkąta (Ericson, „Real-Time Collision Detection”, 5.1.5). */
function odTrojkata(p, P, a, b, c) {
  const v = (i, j) => [P[3 * j] - P[3 * i], P[3 * j + 1] - P[3 * i + 1], P[3 * j + 2] - P[3 * i + 2]], dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const ab = v(a, b), ac = v(a, c), od = (i) => [p[0] - P[3 * i], p[1] - P[3 * i + 1], p[2] - P[3 * i + 2]], ap = od(a), kw = (x, s, t) => { let w = 0; for (let k = 0; k < 3; k++) w += (x[k] - s * ab[k] - t * ac[k]) ** 2; return w; };
  const d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return kw(ap, 0, 0);
  const bp = od(b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return kw(ap, 1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return kw(ap, d1 / (d1 - d3), 0);
  const cp = od(c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return kw(ap, 0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return kw(ap, 0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return kw(ap, 1 - w, w); }
  const m = 1 / (va + vb + vc); return kw(ap, vb * m, vc * m);
}
const normalna = (P, a, b, c) => { const u = [0, 1, 2].map((k) => P[3 * b + k] - P[3 * a + k]), v = [0, 1, 2].map((k) => P[3 * c + k] - P[3 * a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2); return { n: l ? n.map((x) => x / l) : [0, 0, 1], pole: l / 2 }; };

/**
 * Dom z pudeł: w oczkach siatki wysokość dachu (środkowa z 3 × 3 próbek, więc antena nie robi wieży), równe oczka zlane w prostokąty. Ściana schowana za równie wysokim
 * sąsiadem nie powstaje. Oś z to wysokość, model stoi na z = 0. → { P, J } jak wynik upraszczania.
 */
function pudla(pol, I, blad) {
  const lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const i of I) for (let k = 0; k < 2; k++) { lo[k] = Math.min(lo[k], pol[3 * i + k]); hi[k] = Math.max(hi[k], pol[3 * i + k]); }
  const n = [0, 1].map((k) => Math.max(1, Math.round((hi[k] - lo[k]) / (2 * blad)))), [nx, ny] = n, [sx, sy] = [0, 1].map((k) => (hi[k] - lo[k]) / n[k]), R = 3, W = nx * R, prob = new Float32Array(W * ny * R), H = new Float32Array(nx * ny);
  for (let t = 0; t < I.length; t += 3) {
    const v = [0, 1, 2].map((k) => 3 * I[t + k]), X = v.map((q) => (pol[q] - lo[0]) / sx * R - 0.5), Y = v.map((q) => (pol[q + 1] - lo[1]) / sy * R - 0.5), Z = v.map((q) => pol[q + 2]), D = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]); if (Math.abs(D) < 1e-6) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(...Y))); y <= Math.min(ny * R - 1, Math.max(...Y)); y++) for (let x = Math.max(0, Math.ceil(Math.min(...X))); x <= Math.min(W - 1, Math.max(...X)); x++) {
      const a = ((x - X[0]) * (Y[2] - Y[0]) - (y - Y[0]) * (X[2] - X[0])) / D, b = ((X[1] - X[0]) * (y - Y[0]) - (Y[1] - Y[0]) * (x - X[0])) / D; if (a >= 0 && b >= 0 && a + b <= 1) prob[y * W + x] = Math.max(prob[y * W + x], Z[0] + a * (Z[1] - Z[0]) + b * (Z[2] - Z[0]));
    }
  }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const w = []; for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) w.push(prob[(y * R + j) * W + x * R + i]); w.sort((a, b) => a - b); H[y * nx + x] = Math.round(w[w.length >> 1] / blad) * blad; }
  const P = [], J = [], zajete = new Uint8Array(nx * ny), wys = (x, y) => (x < 0 || y < 0 || x >= nx || y >= ny ? 0 : H[y * nx + x]), X = (i) => lo[0] + i * sx, Y = (i) => lo[1] + i * sy;
  const sciana = (...q) => { const o = P.length / 3; for (const r of q) P.push(...r); J.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const h = H[y * nx + x]; if (zajete[y * nx + x] || h < blad * 0.9) continue;
    let w = 1, d = 1; const wolne = (i, j) => !zajete[j * nx + i] && H[j * nx + i] === h; while (x + w < nx && wolne(x + w, y)) w++; for (; y + d < ny; d++) { let ok = true; for (let i = 0; i < w && ok; i++) ok = wolne(x + i, y + d); if (!ok) break; }
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) zajete[(y + j) * nx + x + i] = 1;
    const x0 = X(x), x1 = X(x + w), y0 = Y(y), y1 = Y(y + d), najnizszy = (ile, f) => { let m = Infinity; for (let i = 0; i < ile; i++) m = Math.min(m, f(i)); return m; };
    sciana([x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]);
    let z = najnizszy(w, (i) => wys(x + i, y - 1)); if (z < h) sciana([x0, y0, z], [x1, y0, z], [x1, y0, h], [x0, y0, h]); z = najnizszy(w, (i) => wys(x + i, y + d)); if (z < h) sciana([x1, y1, z], [x0, y1, z], [x0, y1, h], [x1, y1, h]);
    z = najnizszy(d, (i) => wys(x - 1, y + i)); if (z < h) sciana([x0, y1, z], [x0, y0, z], [x0, y0, h], [x0, y1, h]); z = najnizszy(d, (i) => wys(x + w, y + i)); if (z < h) sciana([x1, y0, z], [x1, y1, z], [x1, y1, h], [x1, y0, h]);
  }
  return { P, J };
}

/** Poziomy bryły dalekiej: [{ blad, pol, nor, sr }] — trójkąty po trzy własne wierzchołki, `sr` po `ile` liczb. */
function brylaDaleka({ S }, { pol, indeks, srednia }, ile, { daleka, sklej, krok, zysk, pudla: odPudel }, od, granica) {
  const M = new Map(), nr = new Uint32Array(pol.length / 3), W = []; for (let i = 0; i < nr.length; i++) { const k = [0, 1, 2].map((q) => Math.round(pol[3 * i + q] / sklej)).join(); let v = M.get(k); if (v === undefined) { v = W.length / 3; M.set(k, v); W.push(pol[3 * i], pol[3 * i + 1], pol[3 * i + 2]); } nr[i] = v; }
  const I = [], Z = []; for (let t = 0; t < indeks.length; t += 3) { const a = nr[indeks[t]], b = nr[indeks[t + 1]], c = nr[indeks[t + 2]]; if (a === b || b === c || a === c) continue; I.push(a, b, c); const q = normalna(pol, indeks[t], indeks[t + 1], indeks[t + 2]); Z.push({ ...q, s: [0, 1, 2].map((k) => (pol[3 * indeks[t] + k] + pol[3 * indeks[t + 1] + k] + pol[3 * indeks[t + 2] + k]) / 3), b: Array.from({ length: ile }, (_, k) => (srednia[indeks[t] * ile + k] + srednia[indeks[t + 1] * ile + k] + srednia[indeks[t + 2] * ile + k]) / 3) }); }
  const P0 = Float32Array.from(W), I0 = Uint32Array.from(I), wy = []; let ostatni = Infinity;
  for (let e = Math.max(daleka, od * krok); e < granica; e *= krok) {
    let P = P0, [J] = S.simplify(I0, P0, 3, 0, e, ['ErrorAbsolute', 'Prune']); if (e >= odPudel) { const q = pudla(P0, I0, e); if (q.J.length && q.J.length < J.length * 0.8) { P = q.P; J = q.J; } }
    const n = J.length / 3; if (!n) break; if (n > ostatni * zysk) continue; ostatni = n;
    const N = Array.from({ length: n }, (_, t) => normalna(P, J[3 * t], J[3 * t + 1], J[3 * t + 2]).n), suma = new Float64Array(n * (ile + 1)), strony = new Float64Array(3 * (ile + 1));
    for (const z of Z) {
      let naj = Infinity, kto = 0; for (let t = 0; t < n; t++) { const d = N[t][0] * z.n[0] + N[t][1] * z.n[1] + N[t][2] * z.n[2]; if (d < 0.25) continue; const q = odTrojkata(z.s, P, J[3 * t], J[3 * t + 1], J[3 * t + 2]) + (e * (1 - d)) ** 2 * 4; if (q < naj) { naj = q; kto = t; } }
      const st = z.n[2] > 0.6 ? 0 : z.n[2] < -0.6 ? 1 : 2; for (const [T, o] of naj < Infinity ? [[suma, kto], [strony, st]] : [[strony, st]]) { for (let k = 0; k < ile; k++) T[o * (ile + 1) + k] += z.b[k] * z.pole; T[o * (ile + 1) + ile] += z.pole; }
    }
    const p = new Float32Array(9 * n), q = new Float32Array(9 * n), sr = new Float32Array(3 * n * ile);
    for (let t = 0; t < n; t++) { const st = N[t][2] > 0.6 ? 0 : N[t][2] < -0.6 ? 1 : 2, pole = suma[t * (ile + 1) + ile], [T, o] = pole > 0 || !strony[st * (ile + 1) + ile] ? [suma, t] : [strony, st], w = T[o * (ile + 1) + ile] || 1; for (let k = 0; k < 3; k++) { for (let c = 0; c < 3; c++) { p[9 * t + 3 * k + c] = P[3 * J[3 * t + k] + c]; q[9 * t + 3 * k + c] = N[t][c]; } for (let c = 0; c < ile; c++) sr[(3 * t + k) * ile + c] = T[o * (ile + 1) + c] / w; } }
    wy.push({ blad: e, pol: p, nor: q, sr });
  }
  return wy;
}

/**
 * `model` = { pol, nor (Float32Array po 3), indeks (Uint32Array), stale (Uint8Array na wierzchołek: 1 — nie upraszczaj) | null, ruchome (Uint8Array | null),
 * srednia (Float32Array po `srednich` liczb na wierzchołek: czym jest ta powierzchnia z bardzo daleka) | null }.
 * `od`, `do_` — odcinek błędu [m], w którym ten model w ogóle się rysuje: gotowe poziomy tego samego budynku stykają się tymi samymi liczbami.
 * Zwraca { dodatki: { pol, nor, sr } | null, indeks, grupy: [{ od, ile, blad, rodzic, kula, stozek, ruch }], poziomy: [{ blad, rodzic, trojkaty }] }.
 */
export function drabinaModelu(mo, { pol, nor, indeks, stale = null, ruchome = null, srednia = null, srednich = 0 }, { od = 0, do_ = BEZ_RODZICA, ...N } = {}) {
  const { pierwszy, krok, zysk, wagaNormalnej, daleka } = { ...DRABINA, ...N };
  const stoi = [], rusza = [];
  for (let t = 0; t < indeks.length; t += 3) (ruchome?.[indeks[t]] ? rusza : stoi).push(indeks[t], indeks[t + 1], indeks[t + 2]);
  const I0 = Uint32Array.from(stoi), poziomy = [{ blad: od, I: I0 }];
  for (let e = Math.max(pierwszy, od * krok); e < Math.min(do_, srednia ? daleka : 60) && trojkatow(poziomy.at(-1).I) > TROJKATY; e *= krok) {
    const [I] = mo.S.simplifyWithAttributes(I0, pol, 3, nor, 3, [wagaNormalnej, wagaNormalnej, wagaNormalnej], stale, 0, e, ['ErrorAbsolute', 'Permissive', 'Prune']);
    if (I.length && I.length < poziomy.at(-1).I.length * zysk) poziomy.push({ blad: e, I });
  }
  // Bryła daleka: jej wierzchołki idą za wierzchołkami modelu.
  let pelne = pol, dodatki = null;
  if (srednia && do_ > daleka) {
    const B = brylaDaleka(mo, { pol, indeks: I0, srednia }, srednich, { ...DRABINA, ...N }, od, Math.min(do_, 60)), ile = B.reduce((s, b) => s + b.pol.length, 0);
    pelne = new Float32Array(pol.length + ile); pelne.set(pol); dodatki = { pol: new Float32Array(ile), nor: new Float32Array(ile), sr: new Float32Array(ile / 3 * srednich) };
    let o = 0; for (const b of B) { pelne.set(b.pol, pol.length + o); dodatki.pol.set(b.pol, o); dodatki.nor.set(b.nor, o); dodatki.sr.set(b.sr, o / 3 * srednich); if (b.pol.length / 9 < trojkatow(poziomy.at(-1).I) * zysk) poziomy.push({ blad: b.blad, I: Uint32Array.from({ length: b.pol.length / 3 }, (_, i) => (pol.length + o) / 3 + i) }); o += b.pol.length; }
  }
  const czesci = [], grupy = [], opis = [];
  let baza = 0;
  const dodaj = (I, blad, rodzic, ruch) => {
    if (!I.length) return;
    const p = potnij(mo, I, pelne);
    for (const [o, ile] of p.zakresy) grupy.push({ od: baza + o, ile, blad, rodzic, ruch, ...obwiednia(mo, p.I, o, ile, pelne) });
    czesci.push(p.I); baza += trojkatow(p.I);
  };
  // Końce są otwarte: które źródło budynku stoi w kadrze, rozstrzyga ten, kto je podaje (strona ma tam własną histerezę).
  poziomy.forEach((p, k) => { const blad = k ? p.blad : 0, rodzic = poziomy[k + 1]?.blad ?? BEZ_RODZICA; dodaj(p.I, blad, rodzic, false); opis.push({ blad, rodzic, trojkaty: trojkatow(p.I) }); });
  dodaj(Uint32Array.from(rusza), 0, BEZ_RODZICA, true);
  const wy = new Uint32Array(3 * baza); let k = 0;
  for (const c of czesci) { wy.set(c, k); k += c.length; }
  return { indeks: wy, grupy, poziomy: opis, dodatki };
}
