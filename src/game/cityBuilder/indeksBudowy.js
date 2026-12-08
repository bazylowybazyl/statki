// City builder — POMOCNIKI WSPÓLNE: skrót napisu (klucze stref i podpisy komórek) i kratka krawędzi stanu (zapytania
// w ramce). Czysty JS, bez three, DOM i Math.random.

/** Skrót 64-bitowy (dwa FNV-1a 32) napisu → 16 znaków szesnastkowych. */
export function skrot(s) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = Math.imul(b ^ c ^ (i & 0xff), 2246822519);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

/** Kratka krawędzi stanu (zapytania w ramce, wynik posortowany po id); `filtr(i)` — tylko te krawędzie. */
export function indeksKrawedzi(stan, bok = 200, filtr = null) {
  const m = new Map();
  stan.krawedzie.forEach((k, i) => {
    if (filtr && !filtr(i)) return;
    const A = stan.wezly[k.a], B = stan.wezly[k.b];
    for (let cx = Math.floor(Math.min(A.x, B.x) / bok); cx <= Math.floor(Math.max(A.x, B.x) / bok); cx++) {
      for (let cy = Math.floor(Math.min(A.y, B.y) / bok); cy <= Math.floor(Math.max(A.y, B.y) / bok); cy++) {
        const kl = `${cx},${cy}`;
        if (!m.has(kl)) m.set(kl, []);
        m.get(kl).push(i);
      }
    }
  });
  return {
    bok,
    wRamce(x0, y0, x1, y1) {
      const s = new Set();
      for (let cx = Math.floor(x0 / bok); cx <= Math.floor(x1 / bok); cx++) for (let cy = Math.floor(y0 / bok); cy <= Math.floor(y1 / bok); cy++) for (const i of m.get(`${cx},${cy}`) || []) s.add(i);
      return [...s].sort((p, q) => p - q);
    }
  };
}
