// Tabela `src/game/cityBuilder/podworkaModeli.js`: co stoi na działce modelu domu, a co jest pustym betonem. Z tego powstają podwórka (`podworkaOsiedla.js`).
//   node scripts/budowa-podworka-modeli.mjs [katalog modeli] [plik wyniku]
// Puszczaj po każdej zmianie brył domów mieszkalnych Terra Novy (`tn-os`, `tn-kw`, `tn-pg`, `tn-pz`, `tn-sz`, `tn-dw`, `tn-zg`, `tn-wp`);
// `tests/cityBuilderPodworka.test.mjs` sprawdza, czy tabela zgadza się z plikami.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const RODZINY = /^(tn-(?:os|kw|pg|pz|sz|dw|zg|wp)-.+)\.glb$/;
// raster [m]; `drzwi` w `PALETA_TN` (`materialTn.js`); poniżej `NISKO` bryła stoi na ziemi, wyżej wisi (balkon, łącznik, przejście bramą); balkon wystaje najwyżej `BALKON`
const D = 0.5, DRZWI = 13, NISKO = 2.6, BALKON = 2.6;

/** Siatka `lod0` pliku .glb: pozycje (Y w górę), normalne, rola, indeksy. */
function wczytaj(plik) {
  const b = readFileSync(plik), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(20 + jl + 8), pr = j.meshes[(j.nodes.find((n) => n.name === 'lod0') || j.nodes[0]).mesh].primitives[0];
  const acc = (i) => { const q = j.accessors[i], v = j.bufferViews[q.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[q.componentType], n = q.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[q.type], k = new Uint8Array(n * T.BYTES_PER_ELEMENT), off = (v.byteOffset || 0) + (q.byteOffset || 0); k.set(bin.subarray(off, off + k.length)); return new T(k.buffer); };
  return { P: acc(pr.attributes.POSITION), N: acc(pr.attributes.NORMAL), rola: acc(pr.attributes._ROLA), I: acc(pr.indices) };
}

/**
 * Rzut modelu w układzie domu (front −Y), prostokąty [x0, y0, x1, y1] w metrach: b — bryły na ziemi, p — ziemia pod budynkiem (przejście bramą, podcień),
 * w — balkony i łączniki nad ziemią, m — meble i lampy modelu; d — wejścia na parterze [x, y, kierunek na zewnątrz].
 */
export function rzutModelu(plik) {
  const { P, N, rola, I } = wczytaj(plik); let hx = 0, hy = 0; for (let i = 0; i < P.length; i += 3) { hx = Math.max(hx, Math.abs(P[i])); hy = Math.max(hy, Math.abs(P[i + 2])); }
  // komórka zapasu dookoła, żeby zalewanie obeszło dom
  const W = 2 * Math.ceil(hx / D) + 2, H = 2 * Math.ceil(hy / D) + 2, X0 = -W * D / 2, Y0 = -H * D / 2, wszystko = new Float32Array(W * H), nisko = new Float32Array(W * H), d = [], r1 = (v) => Math.round(v * 10) / 10 + 0;
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]], X = v.map((i) => P[3 * i]), Y = v.map((i) => -P[3 * i + 2]), h = v.map((i) => P[3 * i + 1]), top = Math.max(...h), dol = Math.min(...h); if (top < 0.35) continue;
    const drzwi = Math.round(rola[2 * v[0]]) % 32 === DRZWI && dol < 4;
    if (drzwi) { const cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2, nx = Math.round(N[3 * v[0]]) + 0, ny = Math.round(-N[3 * v[0] + 2]) + 0; if (Math.abs(nx) + Math.abs(ny) === 1 && !d.some((q) => Math.hypot(q[0] - cx, q[1] - cy) < 2 && q[2] === nx && q[3] === ny)) d.push([r1(cx), r1(cy), nx, ny]); }
    // ściany pionowe nie mają pola w rzucie: liczy się ich ślad
    const w = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]), i0 = Math.floor((Math.min(...X) - X0) / D), i1 = Math.floor((Math.max(...X) - X0) / D), j0 = Math.floor((Math.min(...Y) - Y0) / D), j1 = Math.floor((Math.max(...Y) - Y0) / D);
    for (let i = Math.max(0, i0); i <= Math.min(W - 1, i1); i++) for (let j = Math.max(0, j0); j <= Math.min(H - 1, j1); j++) {
      if (Math.abs(w) > 1e-6 && i1 > i0 && j1 > j0) { const x = X0 + (i + 0.5) * D, y = Y0 + (j + 0.5) * D, u = ((x - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y - Y[0])) / w, q = ((X[1] - X[0]) * (y - Y[0]) - (x - X[0]) * (Y[1] - Y[0])) / w; if (u < -0.3 || q < -0.3 || u + q > 1.3) continue; }
      const k = j * W + i; if (top > wszystko[k]) wszystko[k] = top; if ((dol < NISKO || drzwi) && top > nisko[k]) nisko[k] = top;
    }
  }
  // co jest osiągalne po ziemi: zamknięte wnętrze domu nie jest, dziedziniec bez dachu tak
  const doszlo = new Uint8Array(W * H), kolej = [0]; doszlo[0] = 1;
  const sasiedzi = (k, f) => { const i = k % W, j = (k - i) / W; if (i) f(k - 1); if (i < W - 1) f(k + 1); if (j) f(k - W); if (j < H - 1) f(k + W); };
  for (let q = 0; q < kolej.length; q++) sasiedzi(kolej[q], (n) => { if (!doszlo[n] && !nisko[n]) { doszlo[n] = 1; kolej.push(n); } });
  const bryla = new Uint8Array(W * H), nad = new Uint8Array(W * H), m = [], nr = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) { if (nisko[k] || (wszystko[k] && !doszlo[k])) bryla[k] = 1; else if (wszystko[k]) nad[k] = 1; }
  const ramka = (w) => { let a = 1e9, b = 1e9, c = -1, e = -1; for (const k of w) { const i = k % W, j = (k - i) / W; a = Math.min(a, i); b = Math.min(b, j); c = Math.max(c, i); e = Math.max(e, j); } return [r1(X0 + a * D), r1(Y0 + b * D), r1(X0 + (c + 1) * D), r1(Y0 + (e + 1) * D)]; };
  // mała i niska wyspa to mebel albo lampa
  for (let s = 0; s < W * H; s++) { if (!bryla[s] || nr[s]) continue; const w = [s]; nr[s] = 1; let top = 0; for (let q = 0; q < w.length; q++) { top = Math.max(top, wszystko[w[q]]); sasiedzi(w[q], (n) => { if (bryla[n] && !nr[n]) { nr[n] = 1; w.push(n); } }); } if (w.length * D * D < 14 && top < 6) { m.push(ramka(w)); for (const k of w) bryla[k] = 0; } }
  // szczeliny między filarami i ryzalitami: domknięcie
  const rozszerz = (M, n, znak) => { const O = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let v = znak > 0 ? 0 : 1; for (let a = -n; a <= n; a++) for (const [p, q] of [[i + a, j], [i, j + a]]) { if (p < 0 || q < 0 || p >= W || q >= H) continue; if (znak > 0 ? M[q * W + p] : !M[q * W + p]) v = znak > 0 ? 1 : 0; } O[j * W + i] = v; } return O; };
  const domkniete = (M, n) => { const O = rozszerz(rozszerz(M, n, 1), n, -1); for (let k = 0; k < W * H; k++) if (M[k]) O[k] = 1; return O; };
  const B = domkniete(bryla, 2);
  // pod budynkiem, a nie pod balkonem: dalej niż `BALKON` od nieba
  const niebo = new Uint8Array(W * H); for (let k = 0; k < W * H; k++) niebo[k] = !wszystko[k] && !B[k] ? 1 : 0;
  const bliskoNieba = rozszerz(niebo, Math.round(BALKON / D), 1), pod = new Uint8Array(W * H), balkon = new Uint8Array(W * H); for (let k = 0; k < W * H; k++) if (nad[k] && !B[k]) { if (bliskoNieba[k]) balkon[k] = 1; else pod[k] = 1; }
  /** Największe prostokąty po kolei; co wystaje poza większe mniej niż `drobne`, tego nie ma. */
  const prostokaty = (M0, drobne, najmniej) => {
    const M = M0.slice(), out = [], wys = new Int32Array(W);
    for (let raz = 0; raz < 80; raz++) {
      let naj = null; wys.fill(0);
      for (let j = 0; j < H; j++) { const st = []; for (let i = 0; i <= W; i++) { if (i < W) wys[i] = M[j * W + i] ? wys[i] + 1 : 0; const h = i < W ? wys[i] : 0; let od = i; while (st.length && st[st.length - 1][1] >= h) { const [s, g] = st.pop(), pole = g * (i - s); if (!naj || pole > naj.pole) naj = { pole, i0: s, i1: i, j0: j - g + 1, j1: j + 1 }; od = s; } st.push([od, h]); } }
      if (!naj || naj.pole * D * D < najmniej) break;
      for (let j = naj.j0; j < naj.j1; j++) for (let i = naj.i0; i < naj.i1; i++) M[j * W + i] = 0;
      const r = [X0 + naj.i0 * D, Y0 + naj.j0 * D, X0 + naj.i1 * D, Y0 + naj.j1 * D].map(r1); if (!out.some((q) => r[0] >= q[0] - drobne && r[1] >= q[1] - drobne && r[2] <= q[2] + drobne && r[3] <= q[3] + drobne)) out.push(r);
    }
    return out;
  };
  // pojedyncze lampy stoją w trawie, a balkon węższy niż metr nikomu nie przeszkadza
  return { b: prostokaty(B, 0.6, 1.5), p: prostokaty(domkniete(pod, 2).map((v, k) => (v && !B[k] ? 1 : 0)), 0.6, 4), w: prostokaty(balkon, 1, 5), m: m.filter((r) => (r[2] - r[0]) * (r[3] - r[1]) > 1.6), d };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const kat = process.argv[2] || 'dema/budynki-miasta/tn2', wynik = process.argv[3] || 'src/game/cityBuilder/podworkaModeli.js', L = [];
  for (const f of readdirSync(kat).sort()) { const m = RODZINY.exec(f); if (m) L.push(`  '${m[1]}': ${JSON.stringify(rzutModelu(`${kat}/${f}`)).replace(/"/g, '')}`); }
  writeFileSync(wynik, `// Plik z narzędzia \`scripts/budowa-podworka-modeli.mjs\` — nie poprawiaj ręcznie. Co stoi na działce modelu domu, prostokąty [x0, y0, x1, y1] w metrach, front w stronę −Y:\n// b — bryły na ziemi, p — ziemia pod budynkiem, w — balkony i łączniki nad ziemią, m — meble i lampy modelu, d — wejścia [x, y, kierunek na zewnątrz].\nexport const PODWORKA_MODELI = Object.freeze({\n${L.join(',\n')}\n});\n`);
  console.log(`${wynik}: ${L.length} modeli`);
}
