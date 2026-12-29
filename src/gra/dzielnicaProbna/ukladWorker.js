// WORKER PRÓBNEJ DZIELNICY: liczy układ z ziarna (ok. 10 s) i pakuje grunt do gotowych tablic wierzchołków. Raz na start gry z włączoną próbą.
import { ukladDzielnicy } from '../../game/dzielnicaProbna/uklad.js';
import { spakujGrunt } from './pakowanie.js';

self.onmessage = ({ data }) => {
  try {
    const D = ukladDzielnicy(data), grunt = D.kawalki.map(spakujGrunt);
    self.postMessage({ domy: D.domy, propy: D.propy, stan: { wezly: D.stan.wezly, krawedzie: D.stan.krawedzie }, grunt, uwagi: D.uwagi, czasy: D.czasy }, grunt.flatMap((g) => [g.p.buffer, g.n.buffer, g.pow.buffer, g.noc.buffer, g.idx.buffer]));
  } catch (e) { self.postMessage({ blad: String(e?.stack || e) }); }
};
