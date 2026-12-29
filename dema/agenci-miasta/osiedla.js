// dema/agenci-miasta/osiedla.js
//
// SIECI OSIEDLI miasta próbnego: drogi wewnętrzne każdej strefy z `drogiOsiedli.js` gry. Sieć liczy się raz na zabudowę strefy, potem ten sam
// obiekt. W grze tę funkcję poda strona budowy, bo i tak liczy te drogi do obrazu.
import { drogiOsiedla } from '../../src/game/cityBuilder/drogiOsiedli.js';

/** Funkcja (klucz strefy) → sieć albo null; po zmianie dróg albo budynków `miasto.stan` liczy od nowa. */
export function sieciOsiedli(miasto) {
  let krawedzie = null, budynki = null, wg = null;
  const pamiec = new Map();
  return (klucz) => {
    const st = miasto.stan;
    if (st.krawedzie !== krawedzie || st.budynki !== budynki) {
      krawedzie = st.krawedzie; budynki = st.budynki; pamiec.clear();
      wg = new Map(st.strefy.map((s) => [s.klucz, { s, b: [] }]));
      for (const b of budynki) wg.get(b.strefa)?.b.push(b);
    }
    if (!pamiec.has(klucz)) { const w = wg.get(klucz); pamiec.set(klucz, w && w.b.length ? drogiOsiedla(st, w.s, w.b) : null); }
    return pamiec.get(klucz);
  };
}
