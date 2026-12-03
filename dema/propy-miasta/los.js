// Propy miasta — losowość z ziarna (bez Math.random): mulberry32 i drobne pomocniki.
// Ta sama liczba ziarna daje zawsze ten sam ciąg, więc `?ziarno=` odtwarza układ podwórka bit w bit.

/** Generator mulberry32: zwraca funkcję → liczba 0…1 (bez 1). */
export function mulberry32(ziarno) {
  let a = (ziarno >>> 0) || 0x9e3779b9;
  return function los() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ziarno pochodne: ten sam rdzeń + nazwa → niezależny strumień (zmiana jednej części układu nie przesuwa reszty). */
export function ziarnoPochodne(ziarno, nazwa) {
  let h = 2166136261 ^ (ziarno >>> 0);
  const s = String(nazwa);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Wygodne narzędzia na jednym strumieniu. */
export function narzedziaLosu(los) {
  return {
    los,
    zakres: (a, b) => a + (b - a) * los(),
    calk: (a, b) => a + Math.floor(los() * (b - a + 1)),          // całkowita z [a, b]
    wybierz: (tab) => tab[Math.floor(los() * tab.length)],
    szansa: (p) => los() < p,
    przetasuj(tab) {
      const t = tab.slice();
      for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(los() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
      return t;
    }
  };
}
