// WORKER PRÓBNEJ DZIELNICY: liczy układ z ziarna (ok. 10 s) i pakuje grunt do gotowych tablic wierzchołków. Raz na start gry z włączoną próbą.
import { ukladDzielnicy } from '../../game/dzielnicaProbna/uklad.js';
import { RODZAJE } from '../../game/cityPlan/grunt/przekroje.js';
import { spakujGrunt } from './pakowanie.js';

// Biała Terra Nova nie ma neonów: plac zabaw i boisko buildera mają świecące obręcze i linie, więc dostają kamień i trawę.
const K = Object.fromEntries(RODZAJE.map((n, i) => [n, i]));
function bezNeonow(k) { const p = k.pow; for (let i = 0; i < p.length; i += 4) if (p[i] === K.plac_zabaw) p[i] = K.plac_kamien; else if (p[i] === K.boisko) { p[i] = K.trawnik; p[i + 3] = 1; } return k; }

self.onmessage = ({ data }) => {
  try {
    const D = ukladDzielnicy(data), grunt = D.kawalki.map(bezNeonow).flatMap((k) => spakujGrunt(k, 500, K.kraweznik));
    self.postMessage({ domy: D.domy, propy: D.propy, drzewa: D.drzewa, grunt, uwagi: D.uwagi, czasy: D.czasy }, grunt.flatMap((g) => [g.p.buffer, g.n.buffer, g.pow.buffer, g.noc.buffer, g.idx.buffer]));
  } catch (e) { self.postMessage({ blad: String(e?.stack || e) }); }
};
