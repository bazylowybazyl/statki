// OBRYSY WARSTW do druku pod głowicą: jakie części budynku stoją na danej wysokości. Czysty moduł (bez three i DOM), wspólny dla
// wypieku (`scripts/budowa-obrysy-druku.mjs` → `dema/budynki-miasta/tn2/druk.json`) i układania przejazdów (`glowicaDruku.js`).
// CZĘŚĆ to prostokąt [x0, x1, y0, y1] z maską `MASKA` × `MASKA` (wiersze y, bity x): co stoi pod belką w danym miejscu przejazdu.
// Prostokąty jednego poziomu są rozłączne, więc każdy punkt budynku należy do jednej części.
export const MASKA = 24;
/** Części bliższe niż `blisko` m to jedna (mebel dachu przy meblu), na poziomie jest ich najwyżej `najwiecej`; mniejsza niż `bezMaski` m jest pełna. */
export const CZESCI = Object.freeze({ blisko: 2.5, najwiecej: 6, bezMaski: 8 });

const pole = (r) => Math.max(0, r[1] - r[0]) * Math.max(0, r[3] - r[2]);
const suma = (a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])];
/** Odstęp prostokątów [m]; ujemny — zachodzą. */
export const odstep = (a, b) => Math.max(a[0] - b[1], b[0] - a[1], a[2] - b[3], b[2] - a[3]);

/** Łączy prostokąty zachodzące i bliskie, aż będą rozłączne i nie będzie ich za dużo. Kolejność wyniku stała (x, potem y). */
export function polaczCzesci(czesci, { blisko = CZESCI.blisko, najwiecej = CZESCI.najwiecej } = {}) {
  const c = czesci.map((r) => r.slice(0, 4));
  for (;;) {
    let best = null, naj = Infinity;
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
      const d = odstep(c[i], c[j]);
      if (d < blisko) { best = [i, j]; naj = -1; break; }
      if (c.length > najwiecej) { const s = pole(suma(c[i], c[j])) - pole(c[i]) - pole(c[j]); if (s < naj) { naj = s; best = [i, j]; } }
    }
    if (!best) break;
    c[best[0]] = suma(c[best[0]], c[best[1]]); c.splice(best[1], 1);
  }
  return c.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}

/** Czy w części `q` = { r, m } coś stoi w punkcie (x, y); `m` = null — pełna. */
export function stoi(q, x, y) {
  const r = q.r;
  if (x < r[0] || x > r[1] || y < r[2] || y > r[3]) return false;
  if (!q.m) return true;
  const i = Math.min(MASKA - 1, Math.floor((x - r[0]) / (r[1] - r[0]) * MASKA)), j = Math.min(MASKA - 1, Math.floor((y - r[2]) / (r[3] - r[2]) * MASKA));
  return (q.m[j] >> i & 1) === 1;
}

/** Wpis pliku → { h, p: [{ od, do, c: [{ r, m }] }] } w metrach. */
export function czytajObrys(M) {
  const dm = 0.1;
  return { h: M.h * dm, p: M.p.map(([od, dokad, c]) => ({ od: od * dm, do: dokad * dm, c: c.map((q) => ({ r: [q[0] * dm, q[1] * dm, q[2] * dm, q[3] * dm], m: q[4] ? Int32Array.from({ length: MASKA }, (_, j) => parseInt(q[4].slice(j * 6, j * 6 + 6), 16)) : null })) })) };
}

/** Dwa poziomy w jeden: części obu, od nowa połączone, z maską z obu. */
export function zlaczPoziomy(a, b) {
  const c = polaczCzesci([...a.c, ...b.c].map((q) => q.r));
  return { od: Math.min(a.od, b.od), do: Math.max(a.do, b.do), c: c.map((r) => ({ r, m: przepiszMaske(r, a.c, b.c) })) };
}
function przepiszMaske(r, ...listy) {
  const m = new Int32Array(MASKA), dx = (r[1] - r[0]) / MASKA, dy = (r[3] - r[2]) / MASKA;
  let pelna = true;
  for (let j = 0; j < MASKA; j++) {
    for (let i = 0; i < MASKA; i++) {
      let jest = false;
      for (let k = 0; k < 9 && !jest; k++) { const x = r[0] + (i + 0.02 + 0.48 * (k % 3)) * dx, y = r[2] + (j + 0.02 + 0.48 * Math.floor(k / 3)) * dy; for (const l of listy) for (const q of l) if (stoi(q, x, y)) { jest = true; break; } }
      if (jest) m[j] |= 1 << i; else pelna = false;
    }
  }
  return pelna ? null : m;
}
export const poleCzesci = (c) => c.reduce((s, q) => s + pole(q.r), 0);
