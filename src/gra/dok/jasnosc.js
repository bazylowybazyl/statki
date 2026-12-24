// JASNOŚĆ KADŁUBA (moduł czysty): średnia jasność poszycia widzianego z góry, z materiałów modelu i pola trójkątów. Lampy doku i łuki palników są dobrane pod
// ciemny kadłub Atlasa, a na białej Aquili ta sama moc przepala poszycie.
const L = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;

/** 0…1; `d` — dane okrętu (`d.glb.partie`: pozycje, indeksy, barwy wierzchołków, materiał GLB). */
export function jasnoscKadluba(d) {
  let suma = 0, pole = 0;
  for (const p of d.glb?.partie ?? []) {
    const f = p.material?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1], e = p.material?.emissiveFactor; if (e && L(e[0], e[1], e[2]) > .05) continue;
    const b = L(f[0], f[1], f[2]), c = p.col, kr = c ? c.length / p.wierzcholki : 0, sk = c instanceof Uint8Array ? 1 / 255 : c instanceof Uint16Array ? 1 / 65535 : 1, P = p.pos, I = p.idx ?? p.indeks;
    for (let i = 0; i + 2 < I.length; i += 3) {
      const A = I[i] * 3, B = I[i + 1] * 3, C = I[i + 2] * 3, z = ((P[B] - P[A]) * (P[C + 1] - P[A + 1]) - (P[B + 1] - P[A + 1]) * (P[C] - P[A])) / 2; if (!(z > 0)) continue;
      const w = c ? L(c[I[i] * kr], c[I[i] * kr + 1], c[I[i] * kr + 2]) * sk : 1; suma += z * b * w; pole += z;
    }
  }
  return pole > 0 ? suma / pole : .15;
}
/** Mnożnik łuków i nadwyżki lamp: 1 dla ciemnych kadłubów (Atlas .05, Mars .14), mniej dla białych (Aquila .23, jacht .34). */
export const przygaszenie = (j) => Math.max(.3, Math.min(1, .14 / Math.max(.01, j)));
