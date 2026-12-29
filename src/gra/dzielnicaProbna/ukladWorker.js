// WORKER PRÓBNEJ DZIELNICY: liczy układ z ziarna (ok. 15 s) i pakuje grunt do gotowych tablic wierzchołków. Raz na start gry z włączoną próbą. `co` — 'domy' albo 'tarasy', każde w swoim wątku.
import { ukladDzielnicy } from '../../game/dzielnicaProbna/uklad.js';
import { KWARTAL_T, zbudujTarasy } from '../../game/dzielnicaProbna/tarasy.js';
import { scianyTarasow } from '../../game/dzielnicaProbna/scianyTarasow.js';
import { miastoWojsko } from '../../game/ringSzeroki/miastoWojsko.js';
import { RODZAJE } from '../../game/cityPlan/grunt/przekroje.js';
import { spakujGrunt } from './pakowanie.js';

// Biała Terra Nova nie ma neonów: plac zabaw i boisko buildera mają świecące obręcze i linie, więc dostają kamień i trawę.
const K = Object.fromEntries(RODZAJE.map((n, i) => [n, i]));
function bezNeonow(k) { const p = k.pow; for (let i = 0; i < p.length; i += 4) if (p[i] === K.plac_zabaw) p[i] = K.plac_kamien; else if (p[i] === K.boisko) { p[i] = K.trawnik; p[i + 3] = 1; } return k; }
/** Grunt poziomu: wysokość dochodzi po pakowaniu, więc sklejanie wierzchołków działa tak samo na każdym tarasie. */
const spakuj = (k) => spakujGrunt(bezNeonow(k), 500, K.kraweznik).map((g) => { if (k.h) for (let i = 2; i < g.p.length; i += 3) g.p[i] += k.h; return { ...g, poziom: k.poziom ?? null, srodek: [g.srodek[0], g.srodek[1], g.srodek[2] + (k.h || 0)] }; });

function tarasy(dane) {
  const M = miastoWojsko(), k = M.kwartaly[KWARTAL_T], w = M.wieze[k.wieza]; k.rWiezy = w.r; const G = zbudujTarasy({ ...dane, k, wieza: { x: w.x, y: w.z, r: w.r, h: w.h } }), S = scianyTarasow(G.uklad);
  return { ...G, drzewa: [...G.drzewa, ...S.rosliny.map((q, i) => ({ ...q, kat: i * 2.4, ziarno: (i * .618) % 1, odcien: 0, bor: false }))], sciany: S.modele, bramy: S.bramy };
}
self.onmessage = ({ data }) => {
  try {
    const { co, ...dane } = data, D = co === 'tarasy' ? tarasy(dane) : ukladDzielnicy(dane), grunt = D.kawalki.flatMap(spakuj), sciany = D.sciany ?? [];
    self.postMessage({ domy: D.domy, propy: D.propy, drzewa: D.drzewa, grunt, sciany, poziomy: D.poziomy ?? null, uwagi: D.uwagi, czasy: D.czasy }, [...grunt.flatMap((g) => [g.p.buffer, g.n.buffer, g.pow.buffer, g.noc.buffer, g.idx.buffer]), ...sciany.flatMap(({ geo: g }) => [...Object.values(g.attributes).map((a) => (a.data ?? a).array.buffer), g.index.array.buffer])]);
  } catch (e) { self.postMessage({ blad: String(e?.stack || e) }); }
};
