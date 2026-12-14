// NOWA GRA — worker fazy krawędzi płyt (runda 3, 2026-12-14): `fazaKrawedzi` + `ukladZFaza` poza wątkiem strony.
// Wejście { id, G: { pos, nor, col, skA, skB, obj, idx } } (kopie), wyjście { id, U: nowe tablice (przekazane), stat, ms }.
import { fazaKrawedzi, ukladZFaza } from './fazaKrawedzi.js';

self.onmessage = (ev) => {
  const { id, G } = ev.data;
  try {
    const t0 = performance.now();
    const F = fazaKrawedzi(G.pos, G.nor, G.idx, { f32: false });
    const U = ukladZFaza(G, F);
    const bufory = [U.pos, U.nor, U.col, U.skA, U.skB, U.obj, U.faza, U.idx].map((a) => a.buffer);
    self.postMessage({ id, U, stat: { ...F.stat, ...U.stat }, ms: performance.now() - t0 }, bufory);
  } catch (e) {
    self.postMessage({ id, blad: String(e && e.message || e) });
  }
};
