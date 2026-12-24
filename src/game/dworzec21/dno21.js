// DNO KANAŁU POD DWORCEM (czysty moduł): które połówki żeber ringu dworzec odłączył i gdzie trzeba po nich położyć dno.
//
// Dworzec zastępuje ścianę, ale nie drogę: dno zostaje takie, jakie rysuje ring (`przesla21.js`), z tą samą zmianą postaci co przęsło i z tą
// samą regułą otworów. Nad rampami szybkiego toru, klapą kolejki i studniami nawy dna nie ma, bo przez otwór przelatuje okręt.
import { otworyDna21, studniaNawy } from '../ringStocznia/krawedziePrzerwy21.js';
import { zastepowane21 } from './miejsca21.js';

/** → [{ sektor, t, obrot }]: przęsło, środek połówki na łuku [m] i obrót modelu żebra (brzeg kosmosu ma je odwrócone, jak w ringu). */
export function dno21(d, o, pola) {
  const otwory = o.przerwa ? otworyDna21(o) : null, w = [], cw = o.krok / 4;
  for (const { sektor, pole } of zastepowane21(d, pola)) {
    const k = pole - pola.zebra; if (k < 0 || k > 3) continue; const t = (sektor + .5) * o.krok + (k < 2 ? -cw : cw);
    if (otwory && (otwory.some((q) => t > q.od - cw && t < q.do + cw) || studniaNawy(sektor))) continue;
    w.push({ sektor, t, obrot: k % 2 ? 0 : Math.PI });
  }
  return w;
}
