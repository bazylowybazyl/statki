// PALMA NOVA — DAWNY PASAŻ PRZY KANALE na krańcach miasta. Przy lagunie (przęsła 1004–1006) zostaje z niego przód z torem i galerią, do linii
// grobli, a za bastionem wschodnim (1011) odcinek widoczny w ramie bastionu. To te same modele co na reszcie ringu, przycięte płaszczyznami.
import * as THREE from 'three/webgpu';

/** [nazwa partii, model, płaszczyzny { os: 0 | 1 | 2, od?: metry, do?: metry }] — osie modelu: X lot, Y kosmos. */
export const PASAZE_B = Object.freeze([
  ['Pasaz-Brzeg', 'Pasaz', [{ os: 1, od: -1724 }]], ['Pasaz-Brzeg-LOD', 'Pasaz-LOD', [{ os: 1, od: -1724 }]],
  ['Pasaz-Bastion', 'Pasaz', [{ os: 0, od: -300 }]], ['Pasaz-Bastion-LOD', 'Pasaz-LOD', [{ os: 0, od: -300 }]]
]);

/** Nowa geometria z trójkątów po właściwej stronie płaszczyzn; przecięte dostają nowe narożniki z pośrednimi atrybutami. */
export function przytnijGeometrie(geo, plaszczyzny) {
  const nazwy = ['position', 'normal', 'color'], A = nazwy.map((n) => geo.attributes[n]), ix = geo.index, dane = A.map(() => []), ind = [], nr = new Map(), rozm = A.map((a) => a.itemSize);
  const czytaj = (v) => A.flatMap((a, k) => Array.from({ length: rozm[k] }, (_, c) => a.getComponent(v, c)));
  const dodaj = (p) => { const n = dane[0].length / rozm[0]; let o = 0; for (let k = 0; k < A.length; k++) { for (let c = 0; c < rozm[k]; c++) dane[k].push(p[o + c]); o += rozm[k]; } return n; };
  for (let i = 0; i < ix.count; i += 3) {
    const v = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; let w = null, caly = true;
    for (const { os, od = -Infinity, do: koniec = Infinity } of plaszczyzny) if (v.some((j) => { const q = A[0].getComponent(j, os); return q < od || q > koniec; })) caly = false;
    if (caly) { for (const j of v) { if (!nr.has(j)) nr.set(j, dodaj(czytaj(j))); ind.push(nr.get(j)); } continue; }
    w = v.map(czytaj);
    for (const { os, od, do: koniec } of plaszczyzny) for (const [c, znak] of [[od, 1], [koniec, -1]]) {
      if (c === undefined) continue;
      const wy = [];
      for (let k = 0; k < w.length; k++) { const p = w[k], q = w[(k + 1) % w.length], a = (p[os] - c) * znak, b = (q[os] - c) * znak; if (a >= 0) wy.push(p); if (a * b < 0) { const f = a / (a - b); wy.push(p.map((x, j) => x + (q[j] - x) * f)); } }
      w = wy;
    }
    if (w.length < 3) continue;
    const n = w.map(dodaj); for (let k = 1; k + 1 < n.length; k++) ind.push(n[0], n[k], n[k + 1]);
  }
  const g = new THREE.BufferGeometry();
  nazwy.forEach((n, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(dane[k]), rozm[k]))); g.setIndex(ind);
  return g;
}
