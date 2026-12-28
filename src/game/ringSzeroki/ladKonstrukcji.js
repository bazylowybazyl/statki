// LĄD POD KONSTRUKCJĄ (czysty): generator z `teren.js` z miejscem na dolną ścianę i poszycie pleców. Góry schodzą do tarasu przy ścianie, burta i spód lądu
// chowają się za konstrukcję, która je zasłania. Ten sam ląd bierze obraz i zderzenia. `BURTA_KONSTRUKCJI = null` w `konstrukcja.js` przywraca ląd z własną burtą.
import { BURTA_KONSTRUKCJI as B } from './konstrukcja.js';
import { utworzLad } from './teren.js';
import { DOL } from './wymiary.js';

/** `obraz` — siatka obrazu: dolna krawędź lądu cofa się nad arkadę, spód pod poszycie pleców. Rdzeń zostawia pełny przekrój obręczy. */
export function ladKonstrukcji(o, { obraz = false } = {}) {
  const L = utworzLad(o); if (!B) return { ...L, probkaT: (p, D, out) => L.probka(p, D[0], out) };
  if (obraz) L.przekroj(0).spod = B.spod;      // profil jest jeden, a generator nie rusza tego pola
  const od = B.zejscie[0], koniec = B.zejscie[1], dl = koniec - od, w = new Float64Array(1);
  // AGENT: krok fizyki woła `probkaT` z odległością w tablicy, jak `przekrojT` w `teren.js`: V8 pakuje ułamki w argumentach funkcji, których nie włączył do wołającego.
  function probka(p, d, out) { w[0] = d; return probkaT(p, w, out); }
  function probkaT(p, D, out) {
    L.probka(p, D[0], out); const x = (D[0] - od) / dl; if (x >= 1) return out;
    // woda, która sięgała krawędzi, zostawałaby na zboczu tarasu
    const t = x <= 0 ? 0 : x * x * (3 - 2 * x), sucho = (1 - t) * 15000; out.h = B.taras + (out.h - B.taras) * t; out.woda -= sucho; out.koryto -= sucho; return out;
  }
  function punkt(p, d, h, out) { L.punkt(p, d, h, out); if (d < B.prog) out.z = DOL + B.prog; return out; }
  // pola wypisane po kolei: przez kopię obiektu V8 gubi, że to stałe funkcje, i znów pakuje ułamki
  return { r: L.r, kat: L.kat, obwod: L.obwod, szerokosc: L.szerokosc, przekroj: L.przekroj, przekrojT: L.przekrojT, probka, probkaT, punkt: obraz ? punkt : L.punkt };
}
