// NOWA GRA — worker podziału szyb na odłamki (`podzialSzyb.js`) poza wątkiem strony: raz na model z szybami.
// Wejście { id, G: { pos, nor, skA, skB, obj, idx }, nOb, objMat, tylko } (kopie), wyjście { id, R: nowe tablice (przekazane), ms }.
import { rozbijTafle } from './podzialSzyb.js';

self.onmessage = (ev) => {
  const { id, G, nOb, objMat, tylko } = ev.data;
  try {
    const t0 = performance.now(), R = rozbijTafle(G, nOb, objMat, tylko);
    self.postMessage({ id, R, ms: performance.now() - t0 }, Object.values(R).filter(ArrayBuffer.isView).map((a) => a.buffer));
  } catch (e) {
    self.postMessage({ id, blad: String(e?.stack || e) });
  }
};
