// PALMA NOVA, POJAZDY PROMENAD I ALEJ (czyste): kolejka alejowa i wózki na promenadach, kabriolety i wózki na ulicach. Miejsce to wzór z czasu, bez stanu:
// na trasie wszyscy jadą z tą samą prędkością w stałych odstępach, tam jednym pasem, z powrotem drugim, więc nikt nikogo nie dogania. Na końcu trasy
// zawracają łukiem. Trasy daje `zycie.js`.

/** [m/s], odstęp miejsc [m], promień zawracania [m]. */
export const JAZDA = Object.freeze([{ v: 3.4, odstep: 118, luk: 9 }, { v: 10.5, odstep: 58, luk: 8 }]);
const WAGONY = [0, 4.9, 10.8, 16.7], los = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Skład miejsca `nr` na trasie `t`: modele jeden za drugim z odstępem [m] albo null (wolne miejsce). */
export function skladMiejsca(rodzaj, t, nr) {
  const n = los(t * 7 + 3, nr); if (rodzaj === 0) return n < .22 ? ['kolejka_0', 'kolejka_1', n < .11 ? 'kolejka_2' : 'kolejka_1', 'kolejka_2'] : n < .62 ? ['meleks'] : null;
  return n < .52 ? [`auto_b${Math.floor(n * 71) % 3}`] : n < .60 ? ['meleks'] : null;
}
/** Miejsce pojazdu w tablicy wyniku. */
export const POZ = Object.freeze({ x: 0, g: 1, h: 2, kat: 3, pochyl: 4 });
/** Trasa gotowa do liczenia co klatkę: punkty w jednej tablicy, bo liczby w obiektach i zwracane z funkcji lądują na stercie. */
export function przygotujTrase(T, nr) { const n = T.c.p.length, P = new Float64Array(n * 2); T.c.p.forEach((q, i) => { P[i * 2] = q[0]; P[i * 2 + 1] = q[1]; }); return { ...T, i: nr, P, n, H: T.c.h, dl: T.c.dl, krok: T.c.krok, petla: !!T.c.petla, ile: Math.max(1, Math.round(2 * T.c.dl / JAZDA[T.rodzaj].odstep)) }; }

/** Pojazd na trasie `T` (`przygotujTrase`) w chwili `czas` [s] → `wy` (Float64Array, kolejność `POZ`): kat od lotu ku planecie, pochyl + w górę [rad]. `cofniecie` — ile metrów za czołem składu. */
export function pojazd(T, nr, czas, cofniecie, wy) {
  const J = JAZDA[T.rodzaj], dl = T.dl, obieg = 2 * dl, P = T.P; let u = (nr / T.ile * obieg + czas * J.v - cofniecie) % obieg; if (u < 0) u += obieg;
  const tam = u < dl, s = tam ? u : obieg - u, zn = tam ? 1 : -1, doKonca = tam ? dl - s : s, odPoczatku = tam ? s : dl - s, k = Math.min(doKonca, odPoczatku) / J.luk; let b = T.bok * zn, skret = 0;
  // pół łuku przed końcem trasy i pół za nim: pas przechodzi na drugą stronę, a dziób obraca się razem z nim
  if (k < 1 && !T.petla) { const f = Math.PI / 2 * (1 - k), blisko = doKonca < odPoczatku ? 1 : -1; b *= Math.cos(f); skret = blisko * f; }
  const w = Math.min(T.n - 1.001, Math.max(0, s / T.krok)), i = w | 0, f = w - i, o = i ? i - 1 : 0, z = i + 2 < T.n ? i + 2 : T.n - 1, ax = P[i * 2], ag = P[i * 2 + 1], bx = P[i * 2 + 2], bg = P[i * 2 + 3]; let tx = (bx - P[o * 2]) * (1 - f) + (P[z * 2] - ax) * f, tg = (bg - P[o * 2 + 1]) * (1 - f) + (P[z * 2 + 1] - ag) * f; const l = Math.sqrt(tx * tx + tg * tg) || 1; tx /= l; tg /= l;
  const h0 = T.H[i], h1 = T.H[i + 1]; wy[0] = ax + (bx - ax) * f + tg * b; wy[1] = ag + (bg - ag) * f - tx * b; wy[2] = h0 + (h1 - h0) * f; wy[3] = Math.atan2(tg * zn, tx * zn) + skret; wy[4] = Math.atan2(h1 - h0, T.krok) * zn * Math.cos(skret);
}
export { WAGONY };
