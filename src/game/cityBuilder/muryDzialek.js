// City builder — MURY DZIAŁEK BUDOWLI: budowla stoi poziomo na wysokości drogi przed frontem, a droga i sąsiad bywają wyżej. Ziemię na działce ścina
// `terenBudowy.js` (`DZIALKA`), a tutaj powstaje mur oporowy z boków i z tyłu, tam gdzie grunt obok wystaje nad jej poziom. Front zostaje otwarty,
// bo ma wejścia i wjazdy: dostaje samo lico do wysokości chodnika. Czysty JS, bez three i DOM.
import { Bufor } from '../cityPlan/grunt/bufor.js';
import { KAWALEK } from '../cityPlan/grunt/gruntMiasta.js';
import { BUDOWLE } from './budowleBudowy.js';
import { KratkaTarasow, TARASY, mur } from './tarasyOsiedla.js';

const BEZ_SASIADOW = new KratkaTarasow();
/** Grunt mierzy się tyle poza działką [m]: na samym brzegu kratka 8 m miesza go z jej wnętrzem. */
const OBOK = 0.6;
/** Mur boczny zaczyna się tyle za frontem [m], żeby jego koniec chował się za słupkiem sąsiada, zamiast wystawać na chodnik. */
const OD_FRONTU = 0.5;

/** Kawałki gruntu (z gotową wysokością, `bezwzgledne`) z murami budowli `b` o poziomie `L`. `grunt(x, y)` — miasto bez ścinania. */
export function muryDzialki(b, L, grunt) {
  const k = BUDOWLE[b.rodzaj], c = Math.cos(b.obrot), s = Math.sin(b.obrot), hx = k.dl / 2, hy = k.gl / 2, B = new Bufor(KAWALEK);
  const naSwiat = (u, v) => [b.x + u * c - v * s, b.y + u * s + v * c];
  const obok = (x, y) => {
    const dx = x - b.x, dy = y - b.y, u = dx * c + dy * s, v = dy * c - dx * s, pu = hx - Math.abs(u) < 0.3 ? Math.sign(u) * OBOK : 0, pv = hy - Math.abs(v) < 0.3 ? Math.sign(v) * OBOK : 0;
    return grunt(...naSwiat(u + pu, v + pv));
  };
  // przeciwnie do zegara: front (−Y), prawy bok, tył, lewy bok
  const p = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([u, v]) => naSwiat(u, v)), q = { id: b.id, L, p }, front = naSwiat(0, -hy);
  const otw = [{ x: front[0], y: front[1], pol: hx + TARASY.naZewnatrz }];
  const prawy = naSwiat(hx, OD_FRONTU - hy), lewy = naSwiat(-hx, OD_FRONTU - hy);
  for (const [a, z, o] of [[p[0], p[1], otw], [prawy, p[2], []], [p[2], p[3], []], [p[3], lewy, []]]) mur(B, q, a, z, BEZ_SASIADOW, obok, 0, o);
  const kawalki = B.wynik();
  for (const w of kawalki) w.bezwzgledne = true;
  return kawalki;
}
