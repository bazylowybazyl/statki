// Przy wczytaniu modelu. Najdłuższy bok na pół aż znikną długie cięciwy.
// Próg jest wspólny dla obu stron szwu, również na granicy materiałów.
// Drobne detale i osprzęt zostają bez zmian. Wierzchołki nie zmieniają numerów.
export function podzielPlyty(P, M) {
  const n = P.wierzcholki, idx = [], pary = [], xyz = [], srodki = new Map();
  function wsp(i) { return i < n * 3 ? P.pos[i] : xyz[i - n * 3]; }
  function d2(a, b) {
    const x = wsp(a * 3) - wsp(b * 3), y = wsp(a * 3 + 1) - wsp(b * 3 + 1), z = wsp(a * 3 + 2) - wsp(b * 3 + 2);
    return x * x + y * y + z * z;
  }
  function podziel(a, b, c, prog) {
    const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a);
    if (Math.max(ab, bc, ca) <= prog) { idx.push(a, b, c); return; }
    if (bc > ab && bc >= ca) [a, b, c] = [b, c, a];
    else if (ca > ab) [a, b, c] = [c, a, b];
    const klucz = Math.min(a, b) * 0x4000000 + Math.max(a, b);
    let m = srodki.get(klucz);
    if (m === undefined) {
      m = n + pary.length / 2;
      srodki.set(klucz, m);
      pary.push(a, b);
      for (let k = 0; k < 3; k++) xyz.push((wsp(a * 3 + k) + wsp(b * 3 + k)) * 0.5);
    }
    podziel(a, m, c, prog);
    podziel(m, b, c, prog);
  }
  for (let i = 0; i < P.idx.length; i += 3) {
    const a = P.idx[i], b = P.idx[i + 1], c = P.idx[i + 2], o = P.obj[a];
    if (M.typ[o] || !(M.rozmiar[o] > 0)) idx.push(a, b, c);
    else podziel(a, b, c, Math.max(7, M.rozmiar[o] * 0.155) ** 2);
  }
  if (!pary.length) return;
  P.wierzcholki += pary.length / 2;
  P.trojkaty = idx.length / 3;
  P.idx = Uint32Array.from(idx);
  for (const nazwa of ['pos', 'nor', 'col', 'skinA', 'skinB', 'obj']) {
    const src = P[nazwa], krok = src.length / n;
    const dst = P[nazwa] = new src.constructor(P.wierzcholki * krok);
    dst.set(src);
    if (nazwa === 'pos') { dst.set(xyz, n * 3); continue; }
    for (let j = 0; j < pary.length; j += 2) {
      const i = (n + j / 2) * krok, a = pary[j] * krok, b = pary[j + 1] * krok;
      for (let k = 0; k < krok; k++) {
        const v = (dst[a + k] + dst[b + k]) * 0.5;
        dst[i + k] = dst instanceof Uint8Array ? Math.round(v) : v;
      }
      if (nazwa === 'nor') {
        const l = Math.sqrt(dst[i] ** 2 + dst[i + 1] ** 2 + dst[i + 2] ** 2) || 1;
        dst[i] /= l; dst[i + 1] /= l; dst[i + 2] /= l;
      }
    }
  }
}
