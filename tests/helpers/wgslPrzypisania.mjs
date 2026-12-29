import { zmienneWMain } from './wgslZmienne.mjs';

/**
 * Ciche błędy kodu z TSL, których three ani Node nie zgłaszają (reguła `webgpu-tsl`, pułapki 6, 36 i 39): zmienna czytana, zanim na KAŻDEJ drodze
 * dostała wartość (karta podstawia zero), i `smoothstep` ze stałymi krawędziami w złej kolejności. Zwraca listę opisów, pusta = dobrze.
 */
export function bledyPrzypisan(src) {
  src = zmienneWMain(src);
  const zle = [], zmienne = new Set([...src.matchAll(/^\s*var\s+(\w+)\s*:\s*[^=;]+;/gm)].map((m) => m[1]));
  for (const m of src.matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)) if (+m[1] >= +m[2]) zle.push('odwrócone krawędzie: ' + m[0]);
  // Każdy blok ma zbiór zmiennych, które na pewno mają już wartość. Po `if … else` zostają te, które dostały ją w obu gałęziach, a po pętli o stałych
  // granicach te sprzed pierwszego `break`, bo jeden obieg zawsze się wykona.
  let stos = [{ S: new Set(), rodzaj: 'fn' }], poIf = null;
  const gora = () => stos[stos.length - 1], czytaj = (s, nr) => { for (const [, v] of s.matchAll(/(?<![\w.])(\w+)\b/g)) if (zmienne.has(v) && !gora().S.has(v)) { zle.push(`${v} w wierszu ${nr}: ${s.trim().slice(0, 100)}`); gora().S.add(v); } };
  src.split('\n').forEach((wiersz, i) => {
    const t = wiersz.replace(/\/\/.*$/, '').trim(), nr = i + 1;
    const poczatkowa = /^var\s+\w+\s*:[^=]*=\s*(.*)$/.exec(t);
    if (poczatkowa) { czytaj(poczatkowa[1], nr); return; }
    if (!t || /^var[\s<]/.test(t)) return;
    if (/^(@\w+.*\s)?fn\s/.test(t)) { stos = [{ S: new Set(), rodzaj: 'fn' }]; poIf = null; return; }
    const p = /^(\w+)((?:\.\w+|\[[^\]]+\])*)\s*=(?!=)\s*(.*)$/.exec(t);
    if (p && zmienne.has(p[1])) { czytaj(p[3], nr); gora().S.add(p[1]); return; }
    if (/^(break|continue)\b/.test(t)) { const petla = stos.findLast((q) => q.rodzaj === 'petla'); if (petla && !petla.pewne) petla.pewne = new Set(petla.S); }
    if (t.startsWith('}')) {
      if (stos.length < 2) return;
      const z = stos.pop(), galezie = [...(z.przed ?? []), z.S], dalej = /else/.test(t);
      if (z.rodzaj === 'if' && dalej) { czytaj(t.replace(/^\}\s*else/, ''), nr); stos.push({ S: new Set(gora().S), rodzaj: /else\s+if/.test(t) ? 'if' : 'else', przed: galezie }); return; }
      if (z.rodzaj === 'if') { poIf = galezie; return; }
      if (z.rodzaj === 'petla' && z.razem) for (const v of z.pewne ?? z.S) gora().S.add(v);
      if (z.rodzaj === 'else') for (const v of galezie[0]) if (galezie.every((s) => s.has(v))) gora().S.add(v);
      poIf = null; return;
    }
    if (/^else\b/.test(t) && poIf && t.endsWith('{')) { czytaj(t.slice(4), nr); stos.push({ S: new Set(gora().S), rodzaj: /else\s+if/.test(t) ? 'if' : 'else', przed: poIf }); poIf = null; return; }
    czytaj(t, nr);
    if (t.endsWith('{')) { const g = /^for\s*\(.*=\s*(-?\d+)u?\s*;\s*\w+\s*<\s*(-?\d+)u?\s*;/.exec(t); stos.push({ S: new Set(gora().S), rodzaj: /^if\b/.test(t) ? 'if' : 'petla', razem: !!g && +g[1] < +g[2] }); }
  });
  return zle;
}
