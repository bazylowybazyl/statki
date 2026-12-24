// KOLEJKA ALEJOWA przez dworzec miejski: trasa z Blendera (`kolejka21.json`), składy z tego samego rozkładu co wielkie dworce i lista domów,
// które ustępują dworcowi. Czysty moduł. Osie planu miasta względem przystanku: x wzdłuż lotu, g w głąb miasta, z = 0 na główce szyny.
import TRASA from './kolejka21.json' with { type: 'json' };
import { JAZDA, fazaToru } from './jazda21.js';
import { PRZYSTANEK_MIASTA } from './miejsca21.js';

export const KOLEJKA = Object.freeze({ v: 17, a: 1.1, czlonow: 5, czlon: 30, znika: -36 });
/** Tory z długością po łuku: { P: [x, g, z]…, km, dl, stop } — `stop` to miejsce postoju w hali (x = 0). */
export const TORY_KOLEJKI = TRASA.tory.map((P) => {
  const km = new Float64Array(P.length); for (let i = 1; i < P.length; i++) km[i] = km[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]);
  let stop = 0; for (let i = 1; i < P.length; i++) if (P[i][0] * P[i - 1][0] <= 0) { const f = P[i - 1][0] / (P[i - 1][0] - P[i][0]); stop = km[i - 1] + (km[i] - km[i - 1]) * f; break; }
  return { P, km, dl: km[km.length - 1], stop };
});
/** Punkt toru `T` na kilometrze `d` → w: { x, g, z, kx, kg, kz } (k — kierunek jazdy, jednostkowy). */
export function punktKolejki(T, d, w) {
  let a = 0, b = T.km.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T.km[m] <= d) a = m; else b = m; }
  const p = T.P[a], q = T.P[b], l = T.km[b] - T.km[a], f = (d - T.km[a]) / l; w.x = p[0] + (q[0] - p[0]) * f; w.g = p[1] + (q[1] - p[1]) * f; w.z = p[2] + (q[2] - p[2]) * f; w.kx = (q[0] - p[0]) / l; w.kg = (q[1] - p[1]) / l; w.kz = (q[2] - p[2]) / l; return w;
}

const HAM = KOLEJKA.v / KOLEJKA.a, DROGA_HAM = KOLEJKA.v * KOLEJKA.v / (2 * KOLEJKA.a);
/** Droga względem postoju w chwili `t` od zatrzymania: ten sam przebieg co wielkie składy, wolniejszy. */
export function drogaKolejki(t) {
  if (t >= 0 && t <= JAZDA.postoj) return 0; const x = t < 0 ? -t : t - JAZDA.postoj, d = x < HAM ? .5 * KOLEJKA.a * x * x : DROGA_HAM + KOLEJKA.v * (x - HAM); return t < 0 ? -d : d;
}
/** Składy na trasie w chwili `czas`: f(nr toru, tor, kurs, km środka składu, czas od zatrzymania). */
export function skladyKolejki(czas, f) {
  for (let nr = 0; nr < TORY_KOLEJKI.length; nr++) {
    const T = TORY_KOLEJKI[nr], dojazd = HAM + (Math.max(T.stop, T.dl - T.stop) - DROGA_HAM) / KOLEJKA.v + 10, t0 = czas - fazaToru(nr);
    for (let k = Math.ceil((t0 - JAZDA.postoj - dojazd) / JAZDA.odstep); k <= Math.floor((t0 + dojazd) / JAZDA.odstep); k++) { const t = t0 - k * JAZDA.odstep, d = T.stop + drogaKolejki(t), pol = KOLEJKA.czlonow * KOLEJKA.czlon / 2; if (d > pol && d < T.dl - pol) f(nr, T, k, d, t); }
  }
}

/** Oś alei z planu [x, g] i jej g w punkcie x. */
export const OS_ALEI = TRASA.os;
export function osAlei(x) { const O = OS_ALEI; if (x <= O[0][0]) return O[0][1]; for (let i = 1; i < O.length; i++) if (x <= O[i][0]) return O[i - 1][1] + (O[i][1] - O[i - 1][1]) * (x - O[i - 1][0]) / (O[i][0] - O[i - 1][0]); return O[O.length - 1][1]; }

/**
 * Działki planu, które ustępują dworcowi miejskiemu: numery dla `montaz.dzialka(okres, i)`. `dane` — wynik `wczytajDzielnice21`.
 * Domy na placu dworca i pod wiaduktem kolejki, dawny przystanek i odcinki estakady ekspresu przez halę (ich podpory stałyby w holu).
 */
export function dzialkiDworca(dane, L = 36864) {
  const { domy: d, drogi: r, n } = dane, M = PRZYSTANEK_MIASTA, [x0, x1, g0, g1] = M.dzialka, w = [], blisko = (s) => { const x = s - M.s; return x - L * Math.round(x / L); };
  for (let j = 0; j < d.length; j += 8) {
    const x = blisko(d[j]), g = d[j + 1] - M.t; if (Math.abs(x) > 1330 || Math.abs(g) > 260) continue; const c = Math.abs(Math.cos(d[j + 2])), s = Math.abs(Math.sin(d[j + 2])), hx = (c * d[j + 4] + s * d[j + 5]) / 2, hg = (s * d[j + 4] + c * d[j + 5]) / 2;
    if ((x + hx > x0 && x - hx < x1 && g + hg > g0 && g - hg < g1) || Math.abs(g - osAlei(x)) < M.pasKolejki + hg * .92) w.push(j / 8);
  }
  for (const j of dane.ciagi[1].odcinki) { const x = blisko(r[j + 11]), g = (r[j + 1] + r[j + 4]) / 2 - M.t; if (x > M.torOd && x < M.torDo && Math.abs(g) < 20) w.push(n + j / 12); }
  return w;
}
