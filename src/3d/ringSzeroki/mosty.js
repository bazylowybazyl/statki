// Mosty drogowe w zasięgu oka: lista dla `podpory.js`, po kilka kratek na klatkę. Miejsca liczy raz `mostyKratki`.
import { KOLUMN, KRATKA, RZEDOW, mostyKratki } from '../../game/ringSzeroki/drogi.js';

/** Zasięg w kratkach (30 km) i najwięcej nowych kratek na klatkę. */
const ZAS = 3, W_KLATCE = 3;
export function mostyLadu(lad, tabela) {
  const pamiec = new Map(), mosty = []; let ci = NaN, cj = NaN, braki = false;
  return (S) => {
    if (S.odl > 30000) { mosty.length = 0; ci = NaN; return mosty; }
    const i0 = Math.floor(S.X / KRATKA), j0 = Math.floor(S.D / KRATKA); if (i0 === ci && j0 === cj && !braki) return mosty;
    ci = i0; cj = j0; braki = false; mosty.length = 0; let nowe = 0;
    for (let j = Math.max(0, cj - ZAS); j <= Math.min(RZEDOW - 1, cj + ZAS); j++) for (let i = ci - ZAS; i <= ci + ZAS; i++) {
      const ii = ((i % KOLUMN) + KOLUMN) % KOLUMN, klucz = j * KOLUMN + ii; let T = pamiec.get(klucz);
      if (!T) {
        if (nowe++ >= W_KLATCE) { braki = true; continue; }
        T = []; mostyKratki(tabela, lad, ii, j, (...m) => T.push(...m)); if (pamiec.size > 400) pamiec.delete(pamiec.keys().next().value); pamiec.set(klucz, T);
      }
      for (let k = 0; k < T.length; k++) mosty.push(T[k]);
    }
    return mosty;
  };
}
