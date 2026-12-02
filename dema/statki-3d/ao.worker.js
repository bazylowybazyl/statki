// Generator statków 3D — wypiek AO w wątku (Web Worker modułowy strony dema/statki-3d.html).
//
// Wypiek (`gen/ao.js`, czysty moduł) kosztuje ok. 4 µs na wierzchołek — przy okręcie docelowym sekundy. Strona woła go
// tutaj, żeby jej wątek (kurtyna, błędy, hak narzędzi) nie stał. Wejście: { czesci: [{ warstwa, pos, nor, idx, dane }],
// opcje? } (kopie tablic); wyjście: { ao: Float32Array[] (AO per wierzchołek każdej części, bufory przekazane bez
// kopii), statystyki } albo { blad }. Ten sam kod co na wątku strony, więc wynik jest bit w bit ten sam.
import { wypieczAO } from './gen/ao.js';

self.onmessage = (e) => {
  try {
    const czesci = e.data && Array.isArray(e.data.czesci) ? e.data.czesci : null;
    if (!czesci) throw new Error('brak czesci[]');
    const statystyki = wypieczAO({ czesci }, e.data.opcje || {});
    const ao = czesci.map((c) => {
      const n = c.dane.length / 4;
      const a = new Float32Array(n);
      for (let i = 0; i < n; i++) a[i] = c.dane[i * 4 + 1];
      return a;
    });
    self.postMessage({ ao, statystyki }, ao.map((a) => a.buffer));
  } catch (err) {
    self.postMessage({ blad: String((err && err.stack) || err) });
  }
};
