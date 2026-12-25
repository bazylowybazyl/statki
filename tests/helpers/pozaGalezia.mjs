/** Zmienne czytane poza gałęzią, w której dostały wartość: three tworzy zmienną przy pierwszym użyciu, więc wyrażenie policzone
 *  najpierw w `If` jest poza nim zerem, bez błędu. Przypisanie w obu gałęziach `if / else` liczy się jak przed nimi. */
export function pozaGalezia(kod) {
  const zle = [], stos = [new Set()], gora = () => stos[stos.length - 1];
  for (const l of kod.slice(kod.indexOf('// flow')).split('\n')) {
    const s = l.trim();
    if (!s || /^(var|let) /.test(s)) continue;
    if (s.startsWith('}')) {
      const b = stos.pop();
      if (!stos.length) break;
      if (s !== '}') { gora().obok = b; stos.push(new Set()); continue; }   // } else {
      if (gora().obok) { for (const v of b) if (gora().obok.has(v)) gora().add(v); gora().obok = null; } else if (b.warunek) gora().obok = b;
      continue;
    }
    if (!s.startsWith('if')) gora().obok = null;
    const a = s.match(/^(nodeVar\d+)(\.\w+)? = (.*)/);
    for (const [v] of (a ? a[3] : s).matchAll(/\bnodeVar\d+/g)) if (!stos.some((b) => b.has(v))) zle.push(v);
    if (s.endsWith('{')) { const b = new Set(); b.warunek = s.startsWith('if'); stos.push(b); } else if (a) gora().add(a[1]);
  }
  return zle;
}
