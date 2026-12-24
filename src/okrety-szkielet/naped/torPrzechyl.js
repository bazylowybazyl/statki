// PRZECHYŁ OKRĘTU NA TORZE (czysty moduł rdzenia): na obwodzie szyna kładzie się na prawą burtę, a z nią platforma i okręt (`obwod21.js`).
// Poza z trasy ma wtedy trzeci kąt `przechyl` [rad, dodatni = prawa burta w dół]. Bez niego oba wzory dają dokładnie to co dotąd.

/** Kwaternion ustawienia z pozy { kurs, kat, przechyl }: obrót wokół pionu, potem dziób w górę, potem przechył wokół osi okrętu. */
export function ustawienieToru(c, q) {
  const ck = Math.cos(c.kurs / 2), sk = Math.sin(c.kurs / 2), cp = Math.cos(c.kat / 2), sp = Math.sin(c.kat / 2), r = c.przechyl || 0;
  q.x = sk * sp; q.y = -ck * sp; q.z = sk * cp; q.w = ck * cp;
  if (r) { const cr = Math.cos(r / 2), sr = Math.sin(r / 2), { x, y, z, w } = q; q.x = x * cr + w * sr; q.y = y * cr + z * sr; q.z = z * cr - y * sr; q.w = w * cr - x * sr; }
  return q;
}

/** Macierz obrotu (wierszami) z tej samej pozy: kolumny to przód, lewa burta i góra. */
export function macierzToru(c) {
  const k = Math.cos(c.kurs), n = Math.sin(c.kurs), p = Math.cos(c.kat), w = Math.sin(c.kat), r = c.przechyl || 0;
  if (!r) return [k * p, -n, -k * w, n * p, k, -n * w, w, 0, p];
  const cr = Math.cos(r), sr = Math.sin(r); return [k * p, -n * cr - k * w * sr, n * sr - k * w * cr, n * p, k * cr - n * w * sr, -k * sr - n * w * cr, w, p * sr, p * cr];
}

/** Punkt w osiach okrętu → przesunięcie w scenie: o[0…2] dla { x, y, z } w pozie `c`. */
export function punktNaTorze(c, x, y, z, o) {
  const r = c.przechyl || 0;
  if (r) { const cr = Math.cos(r), sr = Math.sin(r), y0 = y; y = y0 * cr - z * sr; z = y0 * sr + z * cr; }
  const nk = Math.cos(c.kurs), ns = Math.sin(c.kurs), pk = Math.cos(c.kat), ps = Math.sin(c.kat), w = pk * x - ps * z;
  o[0] = nk * w - ns * y; o[1] = ns * w + nk * y; o[2] = ps * x + pk * z;
  return o;
}
