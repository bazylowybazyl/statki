// DRABINA MODELU: z jednej siatki robi kilka coraz prostszych i tnie każdą na grupy po najwyżej 128 trójkątów. Czysty JS bez three i strony; `meshoptimizer`
// podaje ten, kto woła (narzędzie w Node albo wątek poboczny).
//
// Wierzchołki zostają te same co w modelu: poziom to tylko nowa lista indeksów, więc barwy, okna i światła przechodzą bez zmian. Upraszcza się KSZTAŁT:
// drobiazg mniejszy niż błąd poziomu znika cały, gęsta krzywizna traci podziały. Trójkąty `stale` (okna, szyldy, ekrany) nie zmieniają się nigdy.
//
// BRYŁA DALEKA (`srednia` w modelu): od błędu `DRABINA.daleka` ściana i okna to już jedna powierzchnia. Model skleja się po samym położeniu i upraszcza bez względu
// na to, co jest czym, a każdy trójkąt dostaje średnią z tego, co WIDAĆ w tym miejscu na modelu: promienie idą z zewnątrz w głąb ściany, więc drzewo na dachu barwi dach,
// a ściana schowana na dziedzińcu nie barwi niczego. Od błędu `DRABINA.pudla` dom składa się z kilku pudeł, jeśli to mniej trójkątów. To jedyne poziomy z nowymi wierzchołkami (`dodatki`, numery od liczby wierzchołków modelu).
//
// Grupa ma dwa progi w metrach jak w `poziomy.js`: rysuje się, gdy blad ≤ t < rodzic, gdzie t to błąd dopuszczalny w odległości, z której patrzy oko.
import { BEZ_RODZICA, TROJKATY } from './poziomy.js';

/** Pierwszy błąd [m], mnożnik między poziomami, a poziom, który zdejmuje mniej niż 1 − `zysk` trójkątów, nie powstaje. */
export const DRABINA = Object.freeze({ pierwszy: 0.012, krok: 1.7, zysk: 0.86, wagaNormalnej: 0.02, daleka: 1.6, sklej: 0.05, pudla: 2.7, delikatne: 0.05, szeroki: 3 });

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

/** Drzewo pudeł nad trójkątami modelu, do promieni. Zwraca `traf(p, d, dal)`: numer pierwszego trójkąta zwróconego do promienia albo −1. */
export function promienie(pol, I) {
  const n = I.length / 3, kol = Uint32Array.from({ length: n }, (_, i) => i), sr = new Float32Array(3 * n), T = new Float64Array(9 * n);      // T: róg A i dwie krawędzie, w kolejności `kol`
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) sr[3 * t + k] = pol[3 * I[3 * t] + k] + pol[3 * I[3 * t + 1] + k] + pol[3 * I[3 * t + 2] + k];
  // Węzeł: pudło 6 liczb; `opis` — [pierwszy trójkąt, ile] w liściu albo [lewy, −prawy] w gałęzi.
  const pudla = [], opis = [];
  const buduj = (od, ile) => {
    const nr = opis.length / 2, o = 6 * nr; pudla.push(1e30, 1e30, 1e30, -1e30, -1e30, -1e30); opis.push(od, ile);
    for (let i = od; i < od + ile; i++) for (let j = 0; j < 3; j++) { const v = 3 * I[3 * kol[i] + j]; for (let k = 0; k < 3; k++) { const x = pol[v + k]; if (x < pudla[o + k]) pudla[o + k] = x; if (x > pudla[o + 3 + k]) pudla[o + 3 + k] = x; } }
    if (ile > 6) { let os = 0; for (let k = 1; k < 3; k++) if (pudla[o + 3 + k] - pudla[o + k] > pudla[o + 3 + os] - pudla[o + os]) os = k; kol.subarray(od, od + ile).sort((x, y) => sr[3 * x + os] - sr[3 * y + os]); const p = ile >> 1, a = buduj(od, p), b = buduj(od + p, ile - p); opis[2 * nr] = a; opis[2 * nr + 1] = -b; }
    return nr;
  };
  if (n) buduj(0, n);
  for (let i = 0; i < n; i++) { const t = 3 * kol[i], a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2]; for (let k = 0; k < 3; k++) { T[9 * i + k] = pol[a + k]; T[9 * i + 3 + k] = pol[b + k] - pol[a + k]; T[9 * i + 6 + k] = pol[c + k] - pol[a + k]; } }
  const B = Float64Array.from(pudla), W = Int32Array.from(opis), stos = new Int32Array(128);
  return (p, d, dal) => {
    const px = p[0], py = p[1], pz = p[2], dx = d[0], dy = d[1], dz = d[2]; let naj = dal, kto = -1, st = 0; if (n) stos[st++] = 0;
    while (st) {
      const nr = stos[--st], o = 6 * nr; let t0 = 0, t1 = naj, mija = false;
      for (let k = 0; k < 3; k++) { const pk = k === 0 ? px : k === 1 ? py : pz, dk = k === 0 ? dx : k === 1 ? dy : dz; if (dk < 1e-9 && dk > -1e-9) { if (pk < B[o + k] || pk > B[o + 3 + k]) { mija = true; break; } continue; } const x = (B[o + k] - pk) / dk, y = (B[o + 3 + k] - pk) / dk; if (x < y) { if (x > t0) t0 = x; if (y < t1) t1 = y; } else { if (y > t0) t0 = y; if (x < t1) t1 = x; } if (t0 > t1) { mija = true; break; } }
      if (mija) continue; const a = W[2 * nr], b = W[2 * nr + 1]; if (b < 0) { stos[st++] = a; stos[st++] = -b; continue; }
      for (let i = a; i < a + b; i++) {
        const q = 9 * i, e1x = T[q + 3], e1y = T[q + 4], e1z = T[q + 5], e2x = T[q + 6], e2y = T[q + 7], e2z = T[q + 8], hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, D = e1x * hx + e1y * hy + e1z * hz; if (D < 1e-9) continue;
        const sx = px - T[q], sy = py - T[q + 1], sz = pz - T[q + 2], u = (sx * hx + sy * hy + sz * hz) / D; if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) / D; if (v < 0 || u + v > 1) continue;
        const l = (e2x * qx + e2y * qy + e2z * qz) / D; if (l > 0 && l < naj) { naj = l; kto = kol[i]; }
      }
    }
    return kto;
  };
}
const normalna = (P, a, b, c) => { const u = [0, 1, 2].map((k) => P[3 * b + k] - P[3 * a + k]), v = [0, 1, 2].map((k) => P[3 * c + k] - P[3 * a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2); return { n: l ? n.map((x) => x / l) : [0, 0, 1], pole: l / 2 }; };

/**
 * Dom z pudeł: w oczkach siatki wysokość dachu (środkowa z 3 × 3 próbek, więc antena nie robi wieży), równe oczka zlane w prostokąty. Ściana schowana za równie wysokim
 * sąsiadem nie powstaje. Oś z to wysokość, model stoi na z = 0. → { P, J } jak wynik upraszczania.
 */
function pudla(pol, I, blad, szerokosc = Infinity) {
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
    let w = 1, d = 1; const wolne = (i, j) => !zajete[j * nx + i] && H[j * nx + i] === h; while (x + w < nx && (w + 1) * sx <= szerokosc && wolne(x + w, y)) w++; for (; y + d < ny; d++) { let ok = true; for (let i = 0; i < w && ok; i++) ok = wolne(x + i, y + d); if (!ok) break; }
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) zajete[(y + j) * nx + x + i] = 1;
    const x0 = X(x), x1 = X(x + w), y0 = Y(y), y1 = Y(y + d), najnizszy = (ile, f) => { let m = Infinity; for (let i = 0; i < ile; i++) m = Math.min(m, f(i)); return m; };
    sciana([x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]);
    let z = najnizszy(w, (i) => wys(x + i, y - 1)); if (z < h) sciana([x0, y0, z], [x1, y0, z], [x1, y0, h], [x0, y0, h]); z = najnizszy(w, (i) => wys(x + i, y + d)); if (z < h) sciana([x1, y1, z], [x0, y1, z], [x0, y1, h], [x1, y1, h]);
    z = najnizszy(d, (i) => wys(x - 1, y + i)); if (z < h) sciana([x0, y1, z], [x0, y0, z], [x0, y0, h], [x0, y1, h]); z = najnizszy(d, (i) => wys(x + w, y + i)); if (z < h) sciana([x1, y0, z], [x1, y1, z], [x1, y1, h], [x1, y0, h]);
  }
  return { P, J };
}

/** Poziomy bryły dalekiej: [{ blad, pol, nor, sr }] — trójkąty po trzy własne wierzchołki, `sr` po `ile` liczb. */
function brylaDaleka({ S }, { pol, miara, krzywizna, indeks, srednia, osobno }, ile, { daleka, sklej, krok, zysk, pudla: odPudel }, od, granica, poprzedni) {
  const M = new Map(), nr = new Uint32Array(pol.length / 3), W = [], Wm = []; for (let i = 0; i < nr.length; i++) { const k = [0, 1, 2].map((q) => Math.round(pol[3 * i + q] / sklej)).join(); let v = M.get(k); if (v === undefined) { v = W.length / 3; M.set(k, v); W.push(pol[3 * i], pol[3 * i + 1], pol[3 * i + 2]); Wm.push(miara[3 * i], miara[3 * i + 1], miara[3 * i + 2]); } nr[i] = v; }
  const I = [], Z = []; for (let t = 0; t < indeks.length; t += 3) { const a = nr[indeks[t]], b = nr[indeks[t + 1]], c = nr[indeks[t + 2]]; if (a === b || b === c || a === c) continue; I.push(a, b, c); const q = normalna(pol, indeks[t], indeks[t + 1], indeks[t + 2]); Z.push({ ...q, b: Array.from({ length: ile }, (_, k) => (srednia[indeks[t] * ile + k] + srednia[indeks[t + 1] * ile + k] + srednia[indeks[t + 2] * ile + k]) / 3) }); }
  const P0 = Float32Array.from(W), Pm = Float32Array.from(Wm), I0 = Uint32Array.from(I), wy = [], traf = promienie(P0, I0);
  // Tafle, które rysuje inny materiał: promień, który trafia najpierw w taflę, liczy się tylko do jej udziału. Inaczej wpadałby przez otwór do środka i przyciemniał ścianę.
  const scian = indeks.length / 3, zTaflami = osobno?.length ? promienie(pol, Uint32Array.from([...indeks, ...osobno])) : null;
  // Średnia strony (dach, spód, ściany) dla trójkąta, w który nie trafił żaden promień.
  const strony = new Float64Array(3 * (ile + 1)); for (const z of Z) { const o = (z.n[2] > 0.6 ? 0 : z.n[2] < -0.6 ? 1 : 2) * (ile + 1); for (let k = 0; k < ile; k++) strony[o + k] += z.b[k] * z.pole; strony[o + ile] += z.pole; } let ostatni = poprzedni;
  for (let e = Math.max(daleka, od * krok); e < granica; e *= krok) {
    let P = P0, [J] = S.simplify(I0, Pm, 3, 0, e, ['ErrorAbsolute', 'Prune']); if (e >= odPudel) { const q = pudla(P0, I0, e, krzywizna ? Math.sqrt(8 * e / krzywizna) : Infinity); if (q.J.length && q.J.length < J.length * 0.8) { P = q.P; J = q.J; } }
    const n = J.length / 3; if (!n) break; if (n > ostatni * zysk) continue; ostatni = n;
    const p = new Float32Array(9 * n), q = new Float32Array(9 * n), sr = new Float32Array(3 * n * ile), cofnij = 2 * e + 2, dal = 2 * cofnij + 6;
    for (let t = 0; t < n; t++) {
      const V = [0, 1, 2].map((k) => 3 * J[3 * t + k]), { n: N, pole } = normalna(P, J[3 * t], J[3 * t + 1], J[3 * t + 2]), K = Math.max(12, Math.min(96, Math.ceil(pole / 1.5))), suma = new Float64Array(ile); let trafien = 0, wszystkich = 0, tafli = 0;
      for (let i = 0; i < K; i++) {
        let u = (0.5 + i * 0.7548776662466927) % 1, v = (0.5 + i * 0.5698402909980532) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; }      // ciąg R2: równo po trójkącie
        const skad = [0, 1, 2].map((k) => P[V[0] + k] + u * (P[V[1] + k] - P[V[0] + k]) + v * (P[V[2] + k] - P[V[0] + k]) + N[k] * cofnij), dokad = N.map((x) => -x);
        if (zTaflami) { const t2 = zTaflami(skad, dokad, dal); if (t2 >= 0) { wszystkich++; if (t2 >= scian) { tafli++; continue; } } }
        const t1 = traf(skad, dokad, dal); if (t1 < 0) continue;
        trafien++; for (let k = 0; k < ile; k++) suma[k] += Z[t1].b[k];
      }
      const st = N[2] > 0.6 ? 0 : N[2] < -0.6 ? 1 : 2, T = trafien ? suma : strony.subarray(st * (ile + 1), st * (ile + 1) + ile), w = trafien || strony[st * (ile + 1) + ile] || 1;
      for (let k = 0; k < 3; k++) { for (let c = 0; c < 3; c++) { p[9 * t + 3 * k + c] = P[V[k] + c]; q[9 * t + 3 * k + c] = N[c]; } for (let c = 0; c < ile; c++) sr[(3 * t + k) * ile + c] = T[c] / w; if (wszystkich) sr[(3 * t + k) * ile + ile - 1] = tafli / wszystkich; }
    }
    wy.push({ blad: e, pol: p, nor: q, sr });
  }
  return wy;
}

/**
 * Jaką część widoku pod skosem zajmują drobne części [%]. Uproszczona ściana potrafi je zakryć albo odsłonić to, co było w niej schowane, a sam błąd [m] tego nie pokazuje.
 * Sześć stron, `n` × `n` promieni.
 */
export function widokDrobnych(pol, I, drobne, n = 40) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of I) for (let k = 0; k < 3; k++) { const v = pol[3 * i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const s = lo.map((v, k) => (v + hi[k]) / 2), R = Math.sqrt(lo.reduce((q, v, k) => q + (hi[k] - v) ** 2, 0)) / 2, traf = promienie(pol, I); let trafien = 0, drobnych = 0;
  for (let a = 0; a < 6; a++) {
    const az = a * Math.PI / 3 + 0.4, el = 0.6, d = [-Math.cos(az) * Math.cos(el), -Math.sin(az) * Math.cos(el), -Math.sin(el)], p = [-Math.sin(az), Math.cos(az), 0], g = [d[1] * p[2] - d[2] * p[1], d[2] * p[0] - d[0] * p[2], d[0] * p[1] - d[1] * p[0]];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const u = ((i + 0.5) / n * 2 - 1) * R, v = ((j + 0.5) / n * 2 - 1) * R, t = traf([0, 1, 2].map((k) => s[k] - d[k] * R * 1.5 + p[k] * u + g[k] * v), d, 4 * R); if (t >= 0) { trafien++; if (drobne[I[3 * t]]) drobnych++; } }
  }
  return trafien ? 100 * drobnych / trafien : 0;
}
/** Czy drobne części wyglądają na poziomie tak samo jak w pełnym modelu. */
const takSamo = (bylo, jest) => Math.abs(jest - bylo) < Math.max(0.4, 0.2 * bylo);

/**
 * Osobne kawałki modelu (sklejone po położeniu): { nr — kawałek na wierzchołek, pole, szer — środkowy z trzech wymiarów }.
 * Cienka płyta ma górę tuż przy spodzie, więc upraszczacz składa ją do zera, choć bywa szeroka na kilka metrów: znikały całe zadaszenia.
 */
function kawalki(pol, I) {
  const n = pol.length / 3, M = new Map(), ojciec = new Int32Array(n).fill(-1), korzen = (v) => { while (ojciec[v] !== v) { ojciec[v] = ojciec[ojciec[v]]; v = ojciec[v]; } return v; };
  for (const v of I) if (ojciec[v] < 0) { ojciec[v] = v; const k = Math.round(pol[3 * v] * 1000) + '|' + Math.round(pol[3 * v + 1] * 1000) + '|' + Math.round(pol[3 * v + 2] * 1000), q = M.get(k); if (q === undefined) M.set(k, v); else ojciec[v] = korzen(q); }
  for (let t = 0; t < I.length; t += 3) for (let k = 1; k < 3; k++) { const a = korzen(I[t]), b = korzen(I[t + k]); if (a !== b) ojciec[b] = a; }
  const nr = new Int32Array(n).fill(-1), numer = new Map(), pudla = []; for (const v of I) if (nr[v] < 0) { const r = korzen(v); let q = numer.get(r); if (q === undefined) { q = numer.size; numer.set(r, q); pudla.push([1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); } nr[v] = q; const p = pudla[q]; for (let k = 0; k < 3; k++) { p[k] = Math.min(p[k], pol[3 * v + k]); p[k + 3] = Math.max(p[k + 3], pol[3 * v + k]); } }
  return { nr, pole: polaKawalkow(pol, I, nr, pudla.length), szer: pudla.map((p) => [p[3] - p[0], p[4] - p[1], p[5] - p[2]].sort((a, b) => a - b)[1]) };
}
/** Pole kawałków widziane z sześciu stron (6 liczb na kawałek): góra płyty może zniknąć, choć spód został. */
function polaKawalkow(pol, I, nr, ile) {
  const w = new Float64Array(6 * ile);
  for (let t = 0; t < I.length; t += 3) {
    const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2], o = 6 * nr[I[t]], ux = pol[b] - pol[a], uy = pol[b + 1] - pol[a + 1], uz = pol[b + 2] - pol[a + 2], vx = pol[c] - pol[a], vy = pol[c + 1] - pol[a + 1], vz = pol[c + 2] - pol[a + 2];
    const x = (uy * vz - uz * vy) / 2, y = (uz * vx - ux * vz) / 2, z = (ux * vy - uy * vx) / 2; w[x < 0 ? o + 1 : o] += Math.abs(x); w[y < 0 ? o + 3 : o + 2] += Math.abs(y); w[z < 0 ? o + 5 : o + 4] += Math.abs(z);
  }
  return w;
}

/**
 * `model` = { pol, nor (Float32Array po 3), indeks (Uint32Array), stale (Uint8Array na wierzchołek: 1 — nie upraszczaj) | null, ruchome (Uint8Array | null),
 * delikatne (Uint8Array | null: cienkie, a ważne dla wyglądu, np. złote listwy; upraszcza się z błędem `DRABINA.delikatne` razy mniejszym, więc gubi podziały, ale nie znika),
 * miara (Float32Array: te same wierzchołki tak odkształcone, jak najmocniej bywają w grze, np. dom wygięty po łuku ulicy; na nich liczy się błąd, bo płaska ściana traci podziały za darmo, a potem nie ma na czym się wygiąć),
 * krzywizna (1/m tego wygięcia, 0 — model się nie gnie),
 * osobno (Uint32Array | null: trójkąty, które rysuje inny materiał, np. szyby z wnętrzem; w poziomach ich nie ma, a bryła daleka dostaje ich udział w OSTATNIEJ ze średnich),
 * opisDalekiej (liczby profilu dla shadera bryły dalekiej, np. wysokość piętra),
 * srednia (Float32Array po `srednich` liczb na wierzchołek: czym jest ta powierzchnia z bardzo daleka) | null }.
 * `od`, `do_` — odcinek błędu [m], w którym ten model w ogóle się rysuje: gotowe poziomy tego samego budynku stykają się tymi samymi liczbami.
 * Zwraca { dodatki: { pol, nor, sr } | null, indeks, grupy: [{ od, ile, blad, rodzic, kula, stozek, ruch }], poziomy: [{ blad, rodzic, trojkaty }] }.
 */
export function drabinaModelu(mo, { pol, nor, indeks, stale = null, ruchome = null, delikatne = null, srednia = null, srednich = 0, opisDalekiej = null, miara = pol, krzywizna = 0, osobno = null }, { od = 0, do_ = BEZ_RODZICA, ...N } = {}) {
  const { pierwszy, krok, zysk, wagaNormalnej, daleka, delikatne: ulga, szeroki } = { ...DRABINA, ...N };
  const stoi = [], rusza = [];
  for (let t = 0; t < indeks.length; t += 3) (ruchome?.[indeks[t]] ? rusza : stoi).push(indeks[t], indeks[t + 1], indeks[t + 2]);
  const I0 = Uint32Array.from(stoi), poziomy = [{ blad: od, I: I0 }];
  // Cienkie listwy osobno: przy wspólnym błędzie znikałyby całe, a to one rysują piętra.
  const zwykle = [], cienkie = []; for (let t = 0; t < I0.length; t += 3) (delikatne?.[I0[t]] ? cienkie : zwykle).push(I0[t], I0[t + 1], I0[t + 2]);
  const C0 = [Uint32Array.from(zwykle), Uint32Array.from(cienkie)], raz = (I, e, zamek) => (I.length ? mo.S.simplifyWithAttributes(I, miara, 3, nor, 3, [wagaNormalnej, wagaNormalnej, wagaNormalnej], zamek, 0, e, ['ErrorAbsolute', 'Permissive', 'Prune'])[0] : I);
  const K = kawalki(miara, C0[0]);
  /** Uproszczenie, w którym kawałek szerszy niż `DRABINA.szeroki` błędów (półtora piksela) z żadnej strony nie traci więcej niż 30% pola. Gdy traci, zostaje nietknięty. */
  const uprosc = (I, e) => {
    const ile = K.szer.length, zamkniete = new Uint8Array(ile); let zamek = stale;
    // Zablokowanie jednych kawałków zmienia kolejność łączenia w reszcie, więc sprawdzam od nowa, aż nic nowego nie ginie.
    for (;;) {
      const J = raz(I, e, zamek), pole = polaKawalkow(miara, J, K.nr, ile); let nowe = 0;
      for (let k = 0; k < ile; k++) {
        if (zamkniete[k] || K.szer[k] <= szeroki * e) continue; let suma = 0; for (let i = 6 * k; i < 6 * k + 6; i++) suma += K.pole[i];
        for (let i = 6 * k; i < 6 * k + 6; i++) if (K.pole[i] > 0.1 * suma && pole[i] < 0.7 * K.pole[i]) { zamkniete[k] = 1; nowe++; break; }
      }
      if (!nowe) return J; zamek = stale ? Uint8Array.from(stale) : new Uint8Array(pol.length / 3); for (const v of I) if (zamkniete[K.nr[v]]) zamek[v] = 1;
    }
  };
  // Straż promieniami tylko tam, gdzie błąd dochodzi do 10 cm: gęsty model z bliska ma go kilka razy mniejszy, a promienie kosztują tam najwięcej.
  const straz = cienkie.length > 0 && Math.min(do_, 60) > 0.1, bylo = straz ? widokDrobnych(miara, I0, delikatne) : 0;
  for (let e = Math.max(pierwszy, od * krok); e < Math.min(do_, srednia ? daleka : 60) && trojkatow(poziomy.at(-1).I) > TROJKATY; e *= krok) {
    const y = raz(C0[1], e * ulga, stale); let I = null;
    for (const lagodniej of [1, 0.5, 0.25, 0.1]) {
      const x = uprosc(C0[0], e * lagodniej); if (zwykle.length && !x.length) continue;      // same listwy bez ściany
      const J = new Uint32Array(x.length + y.length); J.set(x); J.set(y, x.length); if (!straz || takSamo(bylo, widokDrobnych(miara, J, delikatne))) { I = J; break; }
    }
    if (!I) continue;
    if (I.length && I.length < poziomy.at(-1).I.length * zysk) poziomy.push({ blad: e, I });
  }
  // Bryła daleka: jej wierzchołki idą za wierzchołkami modelu.
  let pelne = pol, dodatki = null;
  if (srednia && do_ > daleka) {
    const B = brylaDaleka(mo, { pol, miara, krzywizna, indeks: I0, srednia, osobno }, srednich, { ...DRABINA, ...N }, od, Math.min(do_, 60), trojkatow(poziomy.at(-1).I)), ile = B.reduce((s, b) => s + b.pol.length, 0);
    pelne = new Float32Array(pol.length + ile); pelne.set(pol); dodatki = { opis: opisDalekiej, pol: new Float32Array(ile), nor: new Float32Array(ile), sr: new Float32Array(ile / 3 * srednich) };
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
