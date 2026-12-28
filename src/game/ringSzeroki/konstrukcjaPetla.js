// PĘTLA KLAMRY (czysta): oś pasa dookoła obręczy, wspólna dla brył, głowic tarczy, cienia i zderzeń.
import { TRASA_KLAMRY } from './konstrukcja.js';
import { gesta, norm, styczne } from './konstrukcjaBufor.js';

let _petla = null;
/** Gęsta pętla klamry: [x, b, z, szerokość, grubość], z normalną w płaszczyźnie pętli; wspólna dla obrazu i brył zderzeń. */
export function petlaKlamry() {
  if (_petla) return _petla; const g = gesta(TRASA_KLAMRY.map(([z, b, o, w, h]) => [o, b, z, w * 2, h * 2]), true, 40), St = styczne(g.map((q) => q.slice(0, 3)), true);
  // Strona normalnej wspólna dla całej pętli (na plecach ku kosmosowi): przy porcie pętla nie jest wypukła i punktowy wybór odwracał tam pas.
  const znak = Math.sign(St[0][2]) || 1; _petla = g.map((q, i) => { const n = norm([0, St[i][2] * znak, -St[i][1] * znak]); return { p: q.slice(0, 3), w: q[3] / 2, h: q[4] / 2, t: St[i], n }; }); return _petla;
}
