// PAKOWANIE WIERZCHOŁKÓW próbnej dzielnicy (czyste): te same atrybuty co u buildera, tylko w mniejszych typach. Normalna w trzech bajtach, nocne światło w połówkach.
const _f = new Float32Array(1), _u = new Uint32Array(_f.buffer);
/** Liczba zmiennoprzecinkowa → połówka (zaokrąglona, bez wartości podnormalnych). */
export function polowka(v) {
  _f[0] = v; const x = _u[0], znak = x >>> 16 & 0x8000, w = (x >>> 23 & 255) - 112; if (w <= 0) return znak; if (w >= 31) return znak | 0x7bff; const m = (x & 0x7fffff) + 0x1000; return m & 0x800000 ? znak | w + 1 << 10 : znak | w << 10 | m >>> 13;
}
export function normalne8(n, ile) { const w = new Int8Array(4 * ile); for (let i = 0; i < ile; i++) for (let k = 0; k < 3; k++) w[4 * i + k] = Math.round(Math.max(-1, Math.min(1, n[3 * i + k])) * 127); return w; }

/** Kawałek gruntu buildera → { p (metry dzielnicy), n, pow, noc, idx, srodek, promien, warstwa }. */
export function spakujGrunt(k) {
  const ile = k.pozycje.length / 3, p = new Float32Array(3 * ile), noc = new Uint16Array(4 * ile), a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < ile; i++) { p[3 * i] = k.pozycje[3 * i] + k.ox; p[3 * i + 1] = k.pozycje[3 * i + 1] + k.oy; p[3 * i + 2] = k.pozycje[3 * i + 2]; for (let q = 0; q < 3; q++) { a[q] = Math.min(a[q], p[3 * i + q]); b[q] = Math.max(b[q], p[3 * i + q]); } }
  for (let i = 0; i < noc.length; i++) noc[i] = polowka(k.noc[i]);
  const s = a.map((v, q) => (v + b[q]) / 2); return { warstwa: k.warstwa, p, n: normalne8(k.normalne, ile), pow: new Float32Array(k.pow), noc, idx: new Uint32Array(k.indeksy), srodek: s, promien: Math.hypot(b[0] - s[0], b[1] - s[1], b[2] - s[2]) };
}
