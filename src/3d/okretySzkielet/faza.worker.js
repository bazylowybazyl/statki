// NOWA GRA — worker fazy krawędzi płyt (runda 3, 2026-12-14): `fazaKrawedzi` poza wątkiem strony. Wejście { id, pos, nor,
// idx } (tablice przekazane), wyjście { id, fazaH (Uint16Array float16 × 4 na narożnik — przekazana), stat, ms }.
import { fazaKrawedzi } from './fazaKrawedzi.js';

self.onmessage = (ev) => {
  const { id, pos, nor, idx } = ev.data;
  try {
    const t0 = performance.now();
    const F = fazaKrawedzi(pos, nor, idx, { f32: false });
    self.postMessage({ id, fazaH: F.fazaH, stat: F.stat, ms: performance.now() - t0 }, [F.fazaH.buffer]);
  } catch (e) {
    self.postMessage({ id, blad: String(e && e.message || e) });
  }
};
